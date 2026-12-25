import React, { useEffect, useMemo, useState } from 'react';
import { Check, FileImage, FileText, Minus, X } from 'lucide-react';
import type { UnitLeaveRequestDoc } from '../../types';
import { db } from '../../firebase';
import { isPersonBasedInstitutionUnit, findSwappedPartnerGroupIdx, querySingleDayForGroup } from '../../shiftEngine';
import { checkSwapRest } from '../../utils/restCheck';
import { RestWarning } from '../RestWarning';
import { checkApprovals, fetchParafs, ownDesc, type CheckedStamp, type ParafRecord } from '../../services/paraf';
import { getRequestStageMeta, getWorkflowStepsForRequest, isLeaveRequestPendingStatus } from '../../utils/approvalWorkflow';
import type { AdminConsole } from '../BureauAdminModal';
import { OfficialLeavePetitionPaper, OfficialShiftSwapPaper, requestDateISO } from '../OfficialLeaveSwapForms';
import { getSavedSignatureFromStorage, SignaturePadBox } from '../SignaturePadBox';
import { PaperPanel } from './OfficialPaper';
import { addDays, dayCount, dayMonth, dayRange, millis, plainDesc, recordWord, shiftWord, stagePlace, stampTime, stepName } from './tr';
import { Btn, Card, H2, LinkBtn, MoreMenu, Notice, Row, Sheet, SubPage, TextInput } from './ui';

type StepKind = 'done' | 'me' | 'next' | 'rejected' | 'skipped';

const StepItem: React.FC<{ kind: StepKind; title: string; note?: React.ReactNode; alert?: boolean; last?: boolean }> = ({
  kind,
  title,
  note,
  alert,
  last,
}) => (
  <li className="flex gap-3">
    <span className="flex flex-col items-center gap-1" aria-hidden="true">
      {kind === 'done' ? (
        <span className="w-6 h-6 rounded-full grid place-items-center bg-ya-greenbtn text-white">
          <Check className="w-[15px] h-[15px]" strokeWidth={2.8} />
        </span>
      ) : kind === 'rejected' ? (
        <span className="w-6 h-6 rounded-full grid place-items-center bg-ya-redbtn text-white">
          <X className="w-[15px] h-[15px]" strokeWidth={2.8} />
        </span>
      ) : kind === 'skipped' ? (
        <span className="w-6 h-6 rounded-full grid place-items-center bg-ya-select text-ya-sub">
          <Minus className="w-[15px] h-[15px]" strokeWidth={2.8} />
        </span>
      ) : (
        <span className={`w-6 h-6 rounded-full ${kind === 'me' ? 'border-[7px] border-ya-ink' : 'border-2 border-ya-fieldline'}`} />
      )}
      {!last && <span className="flex-1 w-0.5 min-h-3.5 bg-ya-line" />}
    </span>
    <span className={`min-w-0 flex flex-col gap-0.5 ${last ? '' : 'pb-3'}`}>
      <span className={`text-[15px] font-semibold leading-6 break-words ${kind === 'next' ? 'text-ya-sub' : ''}`}>{title}</span>
      {note && <span className={`text-[13px] lg:text-sm leading-snug ${alert ? 'text-ya-red font-semibold' : 'text-ya-sub'}`}>{note}</span>}
    </span>
  </li>
);

const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="px-3.5 lg:px-4 py-2.5 flex gap-3 text-[15px] leading-snug border-t border-ya-line first:border-t-0">
    <dt className="w-[92px] shrink-0 text-ya-sub">{label}</dt>
    <dd className="flex-1 min-w-0 font-semibold break-words">{children}</dd>
  </div>
);

const CHECK_WORDS: Record<CheckedStamp['check'], string> = {
  VERIFIED: 'kayıt doğrulandı',
  UNRECORDED: '',
  CHANGED: 'içerik onaydan sonra değişmiş',
};

/** Ayrıntı ekranının çevresinden istedikleri; personel ekranı da aynı sözleşmeyi doldurur. */
export type RequestDetailContext = Pick<
  AdminConsole,
  | 'signerName'
  | 'permissionFor'
  | 'approveRequest'
  | 'rejectRequest'
  | 'canDeleteRequest'
  | 'confirmDelete'
  | 'canEditSelectedUnit'
  | 'isReadOnlyPreviewMode'
  | 'openReportPhoto'
  | 'activeUnit'
  | 'allAuthorizedAdmins'
  | 'groupNames'
  | 'isLight'
  | 'onTriggerToast'
> & {
  /** Çizelge okunamıyorsa boşalan nöbetler gösterilmez */
  saved: Pick<AdminConsole['saved'], 'settings' | 'refs'> | null;
  /** Rapor sağlık verisidir: personel ekranında yalnız sahibine açılır */
  hideReportPhoto?: boolean;
  /** Personel ekranı: kendi talebine bakana "onaylayamazsın" denmez, sıranın kimde olduğu söylenir */
  personal?: boolean;
};

interface RequestDetailProps {
  c: RequestDetailContext;
  req: UnitLeaveRequestDoc;
  wide: boolean;
  onClose: () => void;
  /** Çizelgeye elle girilmiş kayıt: onay sırası yoktur */
  isRecord?: boolean;
  /** Çizelgedeki karşılığı */
  record?: AdminConsole['groupedCloudNotes'][number];
  /** Verilirse ayrıntı, sayfa yerine bu katmanda bir pencere olarak açılır */
  sheetLayer?: string;
}

/** Kısa ekranda alan açılınca altındaki düğmeler de görünsün. */
const showWhole = (el: HTMLElement | null) => {
  if (el) requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }));
};

/** Bir talebin ayrıntısı, onay sırası, onay düğmeleri ve belgesi. */
export const RequestDetail: React.FC<RequestDetailProps> = ({ c, req, wide, onClose, isRecord = false, record, sheetLayer }) => {
  const [records, setRecords] = useState<ParafRecord[] | 'unavailable' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [signature, setSignature] = useState(() => getSavedSignatureFromStorage(c.signerName));
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);

  useEffect(() => {
    if (isRecord) return;
    let active = true;
    fetchParafs(db, req.unitId, req.id).then(
      (list) => active && setRecords(list),
      () => active && setRecords('unavailable')
    );
    return () => {
      active = false;
    };
  }, [req.unitId, req.id, req.status, isRecord]);

  const checked = useMemo<UnitLeaveRequestDoc>(
    () => (Array.isArray(records) ? { ...req, approvals: checkApprovals(req, records) } : req),
    [req, records]
  );
  const contentChanged = Object.values(checked.approvals ?? {}).some((s) => (s as Partial<CheckedStamp>)?.check === 'CHANGED');
  const unrecorded = Object.values(checked.approvals ?? {}).some((s) => (s as Partial<CheckedStamp>)?.check === 'UNRECORDED');
  const ownText = plainDesc(ownDesc(req));
  const rejectedBy = (Array.isArray(records) && records.find((r) => r.stage === 'rejected')?.signerName) || req.rejectedBy;

  const isSwap = req.type === 'Nöbet Değişimi';
  const isForm = isSwap || req.type === 'İzin / Rapor';
  const isPending = isLeaveRequestPendingStatus(req.status);
  const permission = c.permissionFor(req);
  const canAct = isPending && permission.canSign && !permission.isSelfBlocked && !c.isReadOnlyPreviewMode;
  const canAdvance = permission.canAdvanceCurrentStage !== false;
  const canDirect = permission.canDirectFinalApprove && getRequestStageMeta(req).nextStatus !== 'APPROVED';
  const unit = c.activeUnit;
  const personBased = isPersonBasedInstitutionUnit(unit);

  // Kişi izinli olunca boş kalacak nöbetler
  const emptyShifts = useMemo(() => {
    if (req.type !== 'İzin / Rapor' || !c.saved) return [];
    const list: string[] = [];
    const total = Math.min(62, dayCount(req.startDate, req.endDate));
    for (let i = 0; i < total; i += 1) {
      const iso = addDays(req.startDate, i);
      const res = querySingleDayForGroup(iso, req.groupIdx, c.saved.settings, c.saved.refs, []);
      if (c.saved.settings.is24HourSystem ? res.dayShift || res.nightShift : false) list.push(`${dayMonth(iso)} 24 saat`);
      else {
        if (res.dayShift) list.push(`${dayMonth(iso)} gündüz`);
        if (res.nightShift) list.push(`${dayMonth(iso)} gece`);
      }
    }
    return list;
  }, [req.type, req.startDate, req.endDate, req.groupIdx, c.saved]);

  // Değişim iki taraftan birinin dinlenmesini kısaltıyorsa onaylayan görsün (yalnız uyarı)
  const restCheck = useMemo(() => {
    const none = { requester: [], partner: [] };
    if (req.type !== 'Nöbet Değişimi' || !c.saved || !req.swapTargetDate || !req.startDate) return none;
    const { settings, refs } = c.saved;
    const partnerGroupIdx =
      typeof req.partnerGroupIdx === 'number' && req.partnerGroupIdx >= 0
        ? req.partnerGroupIdx
        : findSwappedPartnerGroupIdx(
            { id: 0, date: req.startDate, type: req.type, desc: '', isNewRef: false, swapTargetDate: req.swapTargetDate, swapShiftType: req.swapShiftType },
            settings,
            refs
          );
    return checkSwapRest(
      { requesterGroupIdx: req.groupIdx, giveDate: req.startDate, partnerGroupIdx, takeDate: req.swapTargetDate, takeShiftType: req.swapShiftType },
      settings,
      refs
    );
  }, [req.type, req.startDate, req.swapTargetDate, req.swapShiftType, req.groupIdx, req.partnerGroupIdx, c.saved]);

  const approve = async (direct: boolean) => {
    setBusy(true);
    setError('');
    const problem = await c.approveRequest(req, { direct, signatureDataUrl: signature });
    setBusy(false);
    if (problem) setError(problem);
    else setDone('Onayladın.');
  };
  const reject = async () => {
    setBusy(true);
    setError('');
    const problem = await c.rejectRequest(req, reason);
    setBusy(false);
    if (problem) setError(problem);
    else {
      setRejecting(false);
      setDone('Reddettin.');
    }
  };

  const createdAt = millis(req.createdAt);
  const steps = isForm && !isRecord ? getWorkflowStepsForRequest(checked, unit) : [];
  const chain = (
    <Card>
      <ol className="px-3.5 lg:px-4 py-4">
        <StepItem
          kind="done"
          title={isRecord ? 'Çizelgeye işlendi' : `${req.personName} talep etti`}
          note={createdAt ? stampTime(createdAt) : undefined}
          last={!isRecord && steps.length === 0 ? false : steps.length === 0}
        />
        {!isRecord && steps.length === 0 && (
          <StepItem
            last
            kind={isPending ? (canAct ? 'me' : 'next') : req.status === 'APPROVED' ? 'done' : 'rejected'}
            title={isPending ? (canAct ? 'Sıra sende' : 'Yönetici onayı') : req.status === 'APPROVED' ? 'Onaylandı' : `${rejectedBy || 'Yetkili'} reddetti`}
            note={isPending ? 'Onaylanınca çizelgeye işlenir' : req.rejectionReason}
          />
        )}
        {steps.map((step, i) => {
          const last = i === steps.length - 1;
          const stamp = step.stamp as Partial<CheckedStamp> | undefined;
          const role = stepName(step.key);
          if (step.status === 'done') {
            const note = [
              stamp?.signedBy ? role : '',
              stamp?.signedAtIso ? stampTime(new Date(stamp.signedAtIso)) : '',
              stamp?.check ? (stamp.check === 'VERIFIED' && stamp.deviceCheck ? 'ekran kilidiyle doğrulandı' : CHECK_WORDS[stamp.check]) : '',
            ]
              .filter(Boolean)
              .join(', ');
            return (
              <StepItem
                key={step.key}
                last={last}
                kind="done"
                title={stamp?.signedBy ? `${stamp.signedBy} onayladı` : `${role} onayladı`}
                note={note}
                alert={stamp?.check === 'CHANGED'}
              />
            );
          }
          if (step.status === 'skipped') {
            return <StepItem key={step.key} last={last} kind="skipped" title={role} note="Kurum müdürü beklemeden onayladı" />;
          }
          if (step.status === 'rejected') {
            return <StepItem key={step.key} last={last} kind="rejected" title={`${rejectedBy || role} reddetti`} note={req.rejectionReason || role} />;
          }
          if (step.status === 'current') {
            return canAct && canAdvance ? (
              <StepItem key={step.key} last={last} kind="me" title="Sıra sende" note={role} />
            ) : (
              <StepItem key={step.key} last={last} kind="me" title={role} note="Onayı bekleniyor" />
            );
          }
          return <StepItem key={step.key} last={last} kind="next" title={role} note={!isPending ? 'Sıra gelmedi' : step.key === 'director' ? 'Son onayı verir, çizelgeye işlenir' : undefined} />;
        })}
      </ol>
      {unrecorded && (
        <p className="px-3.5 lg:px-4 py-3 border-t border-ya-line text-[13px] lg:text-sm leading-snug text-ya-sub">
          Bu onayların ayrı güvenlik kaydı yok. Adlar ve saatler talepte yazdığı gibi gösteriliyor.
        </p>
      )}
    </Card>
  );

  const facts = (
    <Card>
      <dl>
        <Fact label="Tarih">
          {isSwap
            ? `${dayMonth(req.startDate)}, ${shiftWord(req.swapShiftType)}`
            : `${dayRange(req.startDate, req.endDate)}${dayCount(req.startDate, req.endDate) > 1 ? `, ${dayCount(req.startDate, req.endDate)} gün` : ''}`}
        </Fact>
        {isSwap && req.swapTargetDate && req.swapTargetDate !== req.startDate && <Fact label="Karşılığı">{dayMonth(req.swapTargetDate)}</Fact>}
        {req.swapWithPerson && (
          <Fact label="Kiminle">
            {req.swapWithPerson}
            {!personBased && typeof req.partnerGroupIdx === 'number' && req.partnerGroupIdx >= 0
              ? `, ${c.groupNames[req.partnerGroupIdx] || `${req.partnerGroupIdx + 1}. Grup`}`
              : ''}
          </Fact>
        )}
        {(req.type === 'İcap Nöbeti' || req.type === 'Ek Nöbet') && <Fact label="Nöbet">{shiftWord(req.swapShiftType) === 'gece' ? 'Gece' : 'Gündüz'}</Fact>}
        {personBased ? (
          <Fact label="Sırası">{req.groupIdx + 1}</Fact>
        ) : (
          <Fact label="Grup">{c.groupNames[req.groupIdx] || `${req.groupIdx + 1}. Grup`}</Fact>
        )}
        {emptyShifts.length > 0 && (
          <Fact label="Boşalan nöbet">
            {emptyShifts.slice(0, 5).join(', ')}
            {emptyShifts.length > 5 ? ` ve ${emptyShifts.length - 5} nöbet daha` : ''}
          </Fact>
        )}
        {ownText && <Fact label="Açıklama">{ownText}</Fact>}
      </dl>
      {isSwap && (
        <RestWarning
          className="mx-3.5 lg:mx-4 mb-3.5"
          result={restCheck}
          requesterLabel={req.personName || 'İsteyen'}
          partnerLabel={req.swapWithPerson || 'Karşı kişi'}
          note="Bu yalnız bir uyarı. Talebi yine de onaylayabilirsin."
        />
      )}
    </Card>
  );

  const waitingNote = !isPending
    ? ''
    : c.isReadOnlyPreviewMode
    ? 'Önizlemede yalnız bakabilirsin, onay veremezsin.'
    : permission.isSelfBlocked && !c.personal
    ? /kendi/i.test(permission.waitingForLabel || '')
      ? 'Bu senin talebin. Kendi talebini onaylayamazsın.'
      : 'Bu talebi daha önce onayladın. Bu adımı başka bir yetkili onaylamalı.'
    : req.status === 'PENDING_PARTNER'
    ? `${req.swapWithPerson || 'Karşı personel'} kendi hesabından onaylayacak.`
    : `Sıra ${stagePlace(req.status).toLocaleLowerCase('tr-TR')}.`;

  const actions = (
    <div className="flex flex-col gap-2.5">
      {error && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}
      {done && !error && (
        <Notice tone={done === 'Onayladın.' ? 'ok' : 'plain'}>
          {done}
          {done === 'Onayladın.' && isPending && !canAct && ` Talep şimdi ${stagePlace(req.status).toLocaleLowerCase('tr-TR')}.`}
          {done === 'Onayladın.' && req.status === 'APPROVED' && ' Kayıt çizelgeye işlendi.'}
        </Notice>
      )}
      {canAct && rejecting ? (
        <div ref={showWhole} className="flex flex-col gap-2.5 scroll-mb-6">
          <label className="flex flex-col gap-1.5">
            <span className="text-[15px] font-bold">Neden reddediyorsun?</span>
            <TextInput
              autoFocus
              value={reason}
              maxLength={160}
              placeholder="İstersen boş bırak"
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <div className="flex gap-2.5">
            <Btn big className="flex-1" disabled={busy} onClick={() => setRejecting(false)}>
              Vazgeç
            </Btn>
            <Btn big kind="dangerSolid" className="flex-1" busy={busy} onClick={() => void reject()}>
              Reddi gönder
            </Btn>
          </div>
        </div>
      ) : canAct ? (
        <>
          <div className="flex gap-2.5">
            <Btn big kind="danger" className="flex-1" disabled={busy} onClick={() => setRejecting(true)}>
              Reddet
            </Btn>
            <Btn big kind="green" className="flex-[2]" busy={busy} onClick={() => void approve(!canAdvance)}>
              {canAdvance ? 'Onayla' : 'Son onayı ver'}
            </Btn>
          </div>
          {canDirect && canAdvance && (
            <LinkBtn className="self-center" disabled={busy} onClick={() => void approve(true)}>
              Sırayı beklemeden son onayı ver
            </LinkBtn>
          )}
        </>
      ) : (
        waitingNote && !done && <Notice>{waitingNote}</Notice>
      )}
    </div>
  );

  const paper = isForm && (
    <PaperPanel
      isLight={c.isLight}
      isSwap={isSwap}
      fileBase={`${isSwap ? 'nobet_degisim_formu' : 'izin_dilekcesi'}_${req.personName.trim().replace(/\s+/g, '_').toLocaleLowerCase('tr-TR')}_${req.startDate}`}
      onTriggerToast={c.onTriggerToast}
      render={(ref, withStamps) =>
        isSwap ? (
          <OfficialShiftSwapPaper
            ref={ref}
            unit={unit}
            authorizedAdmins={c.allAuthorizedAdmins}
            showDigitalSignatures={withStamps}
            data={{
              personName: req.personName,
              groupIdx: req.groupIdx,
              startDate: req.startDate,
              swapTargetDate: req.swapTargetDate,
              swapWithPerson: req.swapWithPerson,
              partnerGroupIdx: req.partnerGroupIdx,
              swapShiftType: req.swapShiftType,
              desc: ownDesc(req),
              applicationDateISO: requestDateISO(req.createdAt),
              verificationCode: req.verificationCode,
              approvals: checked.approvals,
              status: req.status,
            }}
          />
        ) : (
          <OfficialLeavePetitionPaper
            ref={ref}
            unit={unit}
            authorizedAdmins={c.allAuthorizedAdmins}
            showDigitalSignatures={withStamps}
            data={{
              personName: req.personName,
              applicantTitle: req.applicantTitle,
              startDate: req.startDate,
              endDate: req.endDate,
              groupIdx: req.groupIdx,
              desc: ownDesc(req),
              applicationDateISO: requestDateISO(req.createdAt),
              verificationCode: req.verificationCode,
              approvals: checked.approvals,
              status: req.status,
            }}
          />
        )
      }
    />
  );

  const hasPhoto = !c.hideReportPhoto && Boolean(req.attachmentDataUrl || req.attachmentStoragePath);
  const extras = (hasPhoto || (isForm && !wide)) && (
    <Card>
      {isForm && !wide && (
        <Row
          lead={<FileText className="w-[22px] h-[22px] shrink-0 text-ya-sub" aria-hidden="true" />}
          title={isSwap ? 'Değişim formunu aç' : 'Dilekçeyi aç'}
          note="Yazdır, paylaş ya da indir"
          onClick={() => setPaperOpen(true)}
        />
      )}
      {hasPhoto && (
        <Row
          lead={<FileImage className="w-[22px] h-[22px] shrink-0 text-ya-sub" aria-hidden="true" />}
          title="Rapor fotoğrafını aç"
          onClick={() => void c.openReportPhoto(req.personName, req)}
        />
      )}
    </Card>
  );

  const alerts = (
    <>
      {contentChanged && (
        <Notice tone="error">Talep onaydan sonra değiştirilmiş. Tarihi ve açıklamayı sahibine sormadan onaylama.</Notice>
      )}
      {records === 'unavailable' && isForm && (
        <p className="text-sm text-ya-sub">Onay kayıtları şu an okunamıyor. Adlar ve saatler belgede yazdığı gibi gösteriliyor.</p>
      )}
    </>
  );

  const signatureBlock = canAct && isForm && (
    signatureOpen ? (
      <SignaturePadBox value={signature} onChange={setSignature} signerName={c.signerName} isLight={c.isLight} compact />
    ) : (
      <LinkBtn className="self-start" onClick={() => setSignatureOpen(true)}>
        {signature ? 'Belgeye eklenecek imza çizimini değiştir' : 'Belgeye imza çizimi ekle'}
      </LinkBtn>
    )
  );

  const menu = (
    <MoreMenu
      label="Diğer işlemler"
      items={[
        !isRecord && c.canDeleteRequest(req) && { label: 'Talebi sil', danger: true, onClick: () => c.confirmDelete([{ req, record }]) },
        record && c.canEditSelectedUnit && { label: 'Kaydı çizelgeden sil', danger: true, onClick: () => c.confirmDelete([{ record, keepPhoto: !isRecord }]) },
      ]}
    />
  );
  const kind = `${recordWord(req)}${isRecord ? '' : ' talebi'}`;

  if (sheetLayer) {
    const text = (
      <>
        <h3 className="text-[22px] font-bold tracking-[-0.02em] leading-tight break-words">{req.personName}</h3>
        {alerts}
        {facts}
        <H2>Onay sırası</H2>
        {chain}
        {signatureBlock}
        {extras}
      </>
    );
    return (
      <Sheet
        isLight={c.isLight}
        layer={sheetLayer}
        wide={wide && Boolean(paper)}
        title={kind}
        onClose={onClose}
        footer={canAct || waitingNote || done ? actions : undefined}
      >
        {wide && paper ? (
          <div className="grid gap-6 items-start grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <div className="min-w-0 flex flex-col gap-4">{text}</div>
            {paper}
          </div>
        ) : (
          text
        )}
        {paperOpen && (
          <Sheet isLight={c.isLight} wide title={kind} onClose={() => setPaperOpen(false)}>
            {paper}
          </Sheet>
        )}
      </Sheet>
    );
  }

  if (!wide) {
    return (
      <SubPage title={kind} onBack={onClose} right={menu} footer={canAct || waitingNote || done ? actions : undefined}>
        <h2 className="text-[26px] font-bold tracking-[-0.02em] leading-tight break-words">{req.personName}</h2>
        {alerts}
        {facts}
        <H2>{isRecord ? 'Kayıt' : 'Onay sırası'}</H2>
        {chain}
        {signatureBlock}
        {extras}
        {paperOpen && (
          <Sheet isLight={c.isLight} wide title={kind} onClose={() => setPaperOpen(false)}>
            {paper}
          </Sheet>
        )}
      </SubPage>
    );
  }

  return (
    // Uzun listede aşağıdaki kayda basınca ayrıntı ekranda kalsın
    <div className="flex-1 min-w-0 @container sticky top-5 max-h-[calc(100dvh-7rem)] overflow-y-auto -mx-2 px-2 pb-2">
      <div className="grid gap-6 items-start @min-[640px]:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="min-w-0 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-2xl font-bold tracking-[-0.02em] leading-tight break-words">{req.personName}</h2>
              <p className="text-[15px] text-ya-sub leading-snug">{kind}</p>
            </div>
            {menu}
          </div>
          {alerts}
          {facts}
          <H2>{isRecord ? 'Kayıt' : 'Onay sırası'}</H2>
          {chain}
          {signatureBlock}
          {extras}
          {actions}
        </div>
        {paper || <div />}
      </div>
    </div>
  );
};
