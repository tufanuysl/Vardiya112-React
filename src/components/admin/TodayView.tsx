import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Megaphone } from 'lucide-react';
import type { InstitutionUnitDoc, UnitLeaveRequestDoc } from '../../types';
import { db } from '../../firebase';
import { parseAnnouncementMeta, resolveSlotPersonnelList } from '../../services/institutionUnitService';
import { matchRequest, listRosterPeople } from '../../services/accessApproval';
import { checkApprovals, fetchParafs } from '../../services/paraf';
import { lastWindowDay } from '../../services/unitDay';
import { groupConsecutiveRecords, isPersonBasedInstitutionUnit, isSecurityNwhMode, toISODate } from '../../shiftEngine';
import type { AdminConsole } from '../BureauAdminModal';
import { getSavedSignatureFromStorage } from '../SignaturePadBox';
import { getAdminRoleMeta, isLeaveRequestPendingStatus } from '../../utils/approvalWorkflow';
import { surveyOf } from '../../utils/survey';
import { dayFlow } from './duty';
import { requestLeave } from './leaveGuard';
import { onDutyNow, peopleOfUnit, unitDaySource, unitNotes } from './onDuty';
import { emptyShiftsOf, swapRestOf } from './requestImpact';
import { Notes, PhoneFlow, whenText, WideFlow, type Waiting } from './TodayFlow';
import { TodayUnits, type UnitDuty } from './TodayUnits';
import { dayMonth, fullDay, leaveWord, millis, requestWish, stagePlace, untilDay } from './tr';
import { Btn, Card, Empty, H2, IconBtn, LinkBtn, PageTitle, Row, Select, useWide } from './ui';
import { unitWord } from './unitLabel';

const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);
const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase('tr-TR') + text.slice(1);

/** Talebin satır içi düğmeleri. Bakılması gereken bir şey varsa onay yalnız ayrıntıdan verilir. */
const RequestActions: React.FC<{
  c: AdminConsole;
  req: UnitLeaveRequestDoc;
  title: string;
  quick: boolean;
  approved: boolean;
  onApproved: () => void;
  onOpen: () => void;
}> = ({ c, req, title, quick, approved, onApproved, onOpen }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const approve = async () => {
    setBusy(true);
    setError('');
    // Önceki onayları doğrulanamayan ya da sonradan değişen talep burada onaylanmaz, uyarısıyla birlikte açılır
    if (Object.keys(req.approvals ?? {}).length > 0) {
      const records = await fetchParafs(db, req.unitId, req.id).catch(() => null);
      const verified = records && Object.values(checkApprovals(req, records)).every((stamp) => stamp?.check === 'VERIFIED');
      if (!verified) {
        setBusy(false);
        onOpen();
        return;
      }
    }
    const problem = await c.approveRequest(req, { signatureDataUrl: getSavedSignatureFromStorage(c.signerName) });
    setBusy(false);
    if (problem) setError(problem);
    else onApproved();
  };

  if (approved) {
    const live = [...c.activeUnitLeaveRequests, ...c.otherUnitRequests].find((r) => r.id === req.id);
    return (
      <p role="status" className="min-h-11 flex items-center gap-2 text-[15px] font-bold text-ya-green">
        <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span>
          {live && isLeaveRequestPendingStatus(live.status) && live.status !== req.status
            ? `Onayladın, sıra ${stagePlace(live.status, isPersonBasedInstitutionUnit(c.allUnits.find((u) => u.id === req.unitId))).toLocaleLowerCase('tr-TR')}`
            : live?.status === 'APPROVED' || (!live && req.unitId !== c.activeUnit?.id)
              ? 'Onayladın, çizelgeye işlendi'
              : 'Onayladın'}
        </span>
      </p>
    );
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {quick && (
          <Btn kind="green" busy={busy} aria-label={`Onayla: ${title}`} onClick={() => void approve()}>
            Onayla
          </Btn>
        )}
        <Btn disabled={busy} aria-label={`İncele: ${title}`} onClick={onOpen}>
          İncele
        </Btn>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[15px] leading-snug font-semibold text-ya-red">
          {error}
        </p>
      )}
    </>
  );
};

/** Kurumun bugünü: bütün birimlerin nöbetleri, yöneticiyi bekleyen işler ve yetkili olduğu birimlerdeki izinliler. */
export const TodayView: React.FC<{ c: AdminConsole }> = ({ c }) => {
  const wide = useWide();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const waitingRef = useRef<HTMLElement>(null);
  const todayISO = toISODate(now);
  const { uiContext, activeUnit } = c;

  const managedIds = useMemo(() => new Set(c.allUnits.map((u) => u.id)), [c.allUnits]);
  const ownUnits = useMemo(() => c.institutionUnits.filter((u) => managedIds.has(u.id)), [c.institutionUnits, managedIds]);
  /** Birimlerin çizelgesi; yöneticinin kendi birimleri önce gelir */
  const schedules = useMemo(
    () =>
      c.institutionUnits
        .filter((u) => Boolean(u.refDate) && peopleOfUnit(u).length > 0)
        .map((unit) => ({
          unit,
          managed: managedIds.has(unit.id),
          source: unit.id === activeUnit?.id ? c.saved : unitDaySource(unit, c.settings, c.unitNotes.get(unit.id) ?? []),
        }))
        .sort((a, b) => Number(b.managed) - Number(a.managed) || a.unit.name.localeCompare(b.unit.name, 'tr-TR')),
    [c.institutionUnits, managedIds, activeUnit?.id, c.saved, c.settings, c.unitNotes]
  );
  const minute = Math.floor(now.getTime() / 60_000);
  const duties = useMemo<UnitDuty[]>(
    () => schedules.map(({ unit, managed, source }) => ({ unit, managed, flow: dayFlow(now, source), duty: onDutyNow(now, source) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [minute, schedules]
  );
  const single = c.institutionUnits.length < 2;
  const flow = useMemo(
    () => (single ? dayFlow(now, c.saved) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [single, minute, c.saved]
  );
  /** Birden çok birimi olan yönetici her işin yanında birimini görür */
  const wordOf = (unitId: string): string => {
    const unit = ownUnits.length > 1 ? ownUnits.find((u) => u.id === unitId) : undefined;
    return unit ? unitWord(unit, ownUnits) : '';
  };

  /** Bir işe gitmeden önce o işin birimini açar */
  const inUnit = (unitId: string, go: () => void) => {
    const unit = unitId === activeUnit?.id ? undefined : c.allUnits.find((u) => u.id === unitId);
    if (!unit) go();
    else
      requestLeave(() => {
        c.onSelectActiveUnit(unit, unit.refGroupIdx);
        go();
      });
  };

  // Burada onaylanan talep, sayfadan çıkılana kadar yerinde "Onayladın" yazarak kalır;
  // yoksa alttaki talebin düğmesi parmağın altına kayar.
  const [approved, setApproved] = useState<UnitLeaveRequestDoc[]>([]);
  const openRequest = (r: UnitLeaveRequestDoc) =>
    inUnit(r.unitId, () => {
      c.setSelectedRequestId(r.id);
      c.navigateToSection('operations', 'pending');
    });
  const mine = [...(uiContext.canManageLeaveAndSwaps ? c.pendingLeaveRequests : []), ...c.otherUnitRequests].filter((r) => {
    const p = c.permissionFor(r);
    return p.canSign && !p.isSelfBlocked && !approved.some((x) => x.id === r.id);
  });
  // Cihazın saati geriyse kayıt gelecekte görünmesin
  const pastTime = (value: unknown) => Math.min(millis(value) ?? Infinity, now.getTime());
  const requests = [...mine, ...approved.filter((r) => managedIds.has(r.unitId))].sort((a, b) => pastTime(a.createdAt) - pastTime(b.createdAt));
  const limit = (wide ? 6 : 3) + approved.length;
  const shown = requests.length > limit ? requests.slice(0, limit - 1) : requests;
  const hidden = requests.slice(shown.length);

  const waiting: Waiting[] = shown.map((r) => {
    const { title, days } = requestWish(r);
    const permission = c.permissionFor(r);
    const source = schedules.find((s) => s.unit.id === r.unitId)?.source ?? c.saved;
    const empty = emptyShiftsOf(r, source);
    const rest = swapRestOf(r, source);
    const restIssue = rest.requester.length + rest.partner.length > 0;
    const hasPhoto = Boolean(r.attachmentDataUrl || r.attachmentStoragePath);
    // Güvenlikte aynı gün iki kişi izinli olamaz; bu denetim birimin bütün kayıtlarını ister, o yüzden birimi açılarak onaylanır
    const needsUnit = r.unitId !== activeUnit?.id && r.type === 'İzin / Rapor' && isSecurityNwhMode(source.settings);
    const isApproved = approved.some((x) => x.id === r.id);
    return {
      id: r.id,
      at: pastTime(r.createdAt),
      where: wordOf(r.unitId),
      title,
      notes: [
        days,
        empty.length > 0 ? `Boşalan nöbet: ${empty.slice(0, 3).join(', ')}${empty.length > 3 ? ` ve ${empty.length - 3} nöbet daha` : ''}` : '',
        isApproved ? '' : restIssue ? 'Dinlenme süresi kısalıyor, önce incele' : hasPhoto ? 'Rapor fotoğrafı ekli, önce incele' : '',
      ],
      actions: (
        <RequestActions
          c={c}
          req={r}
          title={title}
          quick={!restIssue && !hasPhoto && !needsUnit && permission.canAdvanceCurrentStage !== false && !c.isReadOnlyPreviewMode}
          approved={isApproved}
          onApproved={() => setApproved((list) => [...list, r])}
          onOpen={() => openRequest(r)}
        />
      ),
    };
  });
  if (hidden.length > 0) {
    waiting.push({
      id: 'daha',
      at: pastTime(hidden[0].createdAt),
      title: `${hidden.length} talep daha onay bekliyor`,
      notes: [],
      actions: <Btn onClick={() => inUnit(hidden[0].unitId, () => c.navigateToSection('operations', 'pending'))}>Taleplere bak</Btn>,
    });
  }

  const people = useMemo(() => listRosterPeople(c.allUnits), [c.allUnits]);
  const accounts = c.isSuperAdmin ? (c.access.requests ?? []).filter((r) => r.status === 'PENDING') : [];
  if (accounts.length > 0) {
    const matched = accounts.filter((r) => matchRequest(r, people)).length;
    waiting.push({
      id: 'hesap',
      at: Math.max(...accounts.map((r) => pastTime(r.createdAt))),
      title: accounts.length === 1 ? `${accounts[0].name} hesabı için onay bekliyor` : `${accounts.length} hesap onay bekliyor`,
      notes: [
        matched === 0
          ? 'Kime ait olduğunu sen seçeceksin'
          : matched < accounts.length
            ? `${matched} hesap çizelgedeki adla eşleşti`
            : accounts.length === 1
              ? 'Çizelgedeki adla eşleşti'
              : accounts.length === 2
                ? 'İkisi de çizelgedeki adla eşleşti'
                : 'Hepsi çizelgedeki adla eşleşti',
      ],
      actions: <Btn onClick={() => c.navigateToSection('staff', 'accounts')}>{accounts.length === 1 ? 'Hesaba bak' : 'Hesaplara bak'}</Btn>,
    });
  }
  waiting.sort((a, b) => a.at - b.at);

  const emptyPlaces =
    uiContext.lockedGroupIdx !== null
      ? []
      : ownUnits.flatMap((unit) => {
          const count = Array.from({ length: unit.numGroups }, (_, g) => resolveSlotPersonnelList(unit.groupNames?.[g], unit.groupMembers?.[g])).filter(
            (list) => list.length === 0
          ).length;
          if (count === 0 || !c.mayInUnit(unit, ['personnel.edit', 'personnel.create', 'group.edit', 'institution.edit'])) return [];
          return [
            {
              id: unit.id,
              where: wordOf(unit.id),
              title: isPersonBasedInstitutionUnit(unit) ? `${count} sıra boş` : `${count} grupta kimse yok`,
              open: () => inUnit(unit.id, () => c.navigateToSection('staff')),
            },
          ];
        });

  const windowEnd = lastWindowDay(todayISO);
  const onLeave = ownUnits.flatMap((unit) => {
    const own = unit.id === activeUnit?.id;
    if (own ? !uiContext.canManageLeaveAndSwaps && !c.mayInUnit(unit, ['shift.view', 'shift.edit']) : !c.mayInUnit(unit, ['leave.view', 'shift.view', 'shift.edit'])) return [];
    return (own ? c.groupedCloudNotes : groupConsecutiveRecords(unitNotes(unit, c.unitNotes.get(unit.id) ?? [])))
      .filter((g) => g.type === 'İzin / Rapor' && g.startDate <= todayISO && g.endDate >= todayISO)
      .map((g) => {
        const kind = leaveWord(g.desc);
        // Öteki birimlerde yalnız önümüzdeki günler okunur; sınırda biten iznin gerçek sonu bilinmez
        const open = !own && g.endDate >= windowEnd;
        const until = open ? '' : g.endDate === todayISO ? 'bugün ' : `${untilDay(g.endDate)} kadar `;
        return {
          key: `${unit.id}_${g.key}`,
          name: g.personName,
          text: [
            wordOf(unit.id),
            `${until}${kind === 'Rapor' || kind === 'İzin' ? 'izinli' : `${kind.toLocaleLowerCase('tr-TR').replace('izni', 'izin')}de`}`,
          ]
            .filter(Boolean)
            .join(', '),
          open: c.mayInUnit(unit, ['leave.view', 'leave.edit', 'leave.approve', 'leave.approve_gs', 'leave.approve_bureau', 'leave.approve_director'])
            ? () =>
                inUnit(unit.id, () => {
                  c.setSelectedRequestId(`saved_${g.key}`);
                  c.navigateToSection('operations', 'history');
                })
            : undefined,
        };
      });
  });

  const announcements = c.activeUnitAnnouncements.filter((a) => {
    const meta = parseAnnouncementMeta(a);
    return !meta.isGroupChange && !meta.isPersonal && !surveyOf(a);
  });
  const canAnnounce = uiContext.canManageSettings && Boolean(activeUnit);
  const writeAnnouncement = () => c.navigateToSection('announcements');

  if (!activeUnit) {
    return (
      <>
        <PageTitle>{fullDay(now)}</PageTitle>
        <Empty action={c.canAddUnit && <Btn kind="solid" onClick={() => c.handlePrepareNewUnit()}>Birim ekle</Btn>}>
          {c.canAddUnit ? 'Henüz birim yok. İlk birimi ekleyince nöbetler burada görünür.' : 'Görebileceğin bir birim yok.'}
        </Empty>
      </>
    );
  }

  const leaveSection = onLeave.length > 0 && (
    <section className="min-w-0 flex flex-col gap-2.5">
      <H2>İzinli olanlar</H2>
      <ul className="flex flex-col lg:flex-row lg:flex-wrap gap-1.5">
        {onLeave.map((g) => {
          const cls = 'w-full min-h-11 px-4 py-2.5 rounded-xl bg-ya-leave text-ya-leaveink text-left text-[15px] leading-snug break-words';
          const label = (
            <>
              <strong className="font-bold">{g.name}</strong>, {g.text}
            </>
          );
          return (
            <li key={g.key} className="min-w-0">
              {g.open ? (
                <button type="button" className={`${cls} cursor-pointer hover:brightness-95 transition`} onClick={g.open}>
                  {label}
                </button>
              ) : (
                <p className={cls}>{label}</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );

  // Kurumda birden çok birim varsa duyurular Yönetim'de, birimiyle birlikte görünür
  const announceSection = single && announcements.length > 0 && (
    <section className="min-w-0 lg:max-w-2xl flex flex-col gap-2.5">
      <H2>{announcements.length > 1 ? 'Yayındaki duyurular' : 'Yayındaki duyuru'}</H2>
      <Card>
        {announcements.slice(0, 2).map((a) => {
          const at = millis(a.createdAt);
          return (
            <Row
              key={a.id}
              title={a.title}
              note={at ? `${dayMonth(toISODate(new Date(at)))}, herkese` : 'Herkese'}
              onClick={uiContext.canManageSettings ? writeAnnouncement : undefined}
            />
          );
        })}
      </Card>
    </section>
  );

  const roles = uiContext.assignments;
  const roleSwitch = roles.length > 1 && (
    <Select
      aria-label="Hangi görevinle bakıyorsun?"
      value={uiContext.activeAssignmentId || roles[0].id}
      onChange={(e) => c.handleAssignmentSwitch(e.target.value)}
    >
      {roles.map((a) => {
        const unit = c.allUnits.find((u) => u.id === a.unitId);
        return (
          <option key={a.id} value={a.id}>
            {getAdminRoleMeta(a.adminRole).shortLabel}, {unit?.name || a.city || 'bütün birimler'}
          </option>
        );
      })}
    </Select>
  );
  // Birden çok ilde yetkisi olan yönetici bir seferde bir ilin kurumuna bakar
  const cities = Array.from(new Map(c.allUnits.map((u): [string, InstitutionUnitDoc] => [u.city, u]))).sort(([a], [b]) => a.localeCompare(b, 'tr-TR'));
  const citySwitch = cities.length > 1 && (
    <Select
      aria-label="Hangi il?"
      value={activeUnit.city}
      onChange={(e) => {
        const unit = c.allUnits.find((u) => u.city === e.target.value);
        if (unit) requestLeave(() => c.onSelectActiveUnit(unit, unit.refGroupIdx));
      }}
    >
      {cities.map(([city]) => (
        <option key={city} value={city}>
          {city}
        </option>
      ))}
    </Select>
  );

  const jobCount = waiting.length;
  const showJobs = uiContext.canManageLeaveAndSwaps || jobCount > 0 || emptyPlaces.length > 0;
  const jobCard = 'min-w-0 px-5 pt-4 pb-[18px] rounded-[20px] border border-ya-line bg-ya-card flex flex-col gap-1';
  const jobSection = showJobs && (
    <section ref={waitingRef} className="scroll-mt-4 flex flex-col gap-2.5">
      <H2>Seni bekleyenler</H2>
      {jobCount === 0 && emptyPlaces.length === 0 ? (
        <p className="text-[15px] text-ya-sub">Bekleyen işin yok.</p>
      ) : (
        <ul className="grid gap-3 lg:gap-3.5 lg:grid-cols-[repeat(auto-fill,minmax(290px,1fr))]">
          {waiting.map((w) => (
            <li key={w.id} className={jobCard}>
              <p className="text-[15px] text-ya-sub">
                {upperFirst([w.where, `${toISODate(new Date(w.at)) === todayISO ? 'bugün ' : ''}${lowerFirst(whenText(new Date(w.at), now))}`].filter(Boolean).join(', '))}
              </p>
              <p className="text-lg font-bold leading-snug break-words">{w.title}</p>
              <Notes lines={w.notes} />
              <div className="mt-auto pt-2.5">{w.actions}</div>
            </li>
          ))}
          {emptyPlaces.map((p) => (
            <li key={p.id} className={jobCard}>
              {p.where && <p className="text-[15px] text-ya-sub">{p.where}</p>}
              <p className="text-lg font-bold leading-snug break-words">{p.title}</p>
              <Notes lines={['Kişileri Personel sayfasından ekle']} />
              <div className="mt-auto pt-2.5">
                <Btn onClick={p.open}>Personel sayfasını aç</Btn>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const phoneRail = !wide && flow;
  const undefinedOrder = <Empty>Bu birimin nöbet düzeni henüz tanımlı değil.</Empty>;
  return (
    <>
      <div>
        <PageTitle
          actions={
            <>
              {citySwitch && <div className="hidden lg:block w-[190px]">{citySwitch}</div>}
              {roleSwitch && <div className="hidden lg:block w-[290px]">{roleSwitch}</div>}
              {canAnnounce && (
                <>
                  <IconBtn label="Duyuru yaz" className="md:hidden -mr-2" onClick={writeAnnouncement}>
                    <Megaphone className="w-[22px] h-[22px]" aria-hidden="true" />
                  </IconBtn>
                  <Btn icon={<Megaphone className="w-[19px] h-[19px]" aria-hidden="true" />} className="max-md:hidden" onClick={writeAnnouncement}>
                    Duyuru yaz
                  </Btn>
                </>
              )}
            </>
          }
        >
          {fullDay(now)}
        </PageTitle>
        {!wide &&
          uiContext.canManageLeaveAndSwaps &&
          (jobCount === 0 ? (
            <p className="text-[15px] text-ya-sub">Seni bekleyen iş yok.</p>
          ) : (
            !phoneRail && (
              <LinkBtn className="self-start" onClick={() => waitingRef.current?.scrollIntoView({ behavior: 'smooth' })}>
                Seni bekleyen {jobCount} iş var
              </LinkBtn>
            )
          ))}
      </div>
      {!wide && citySwitch}
      {!wide && roleSwitch}
      {!flow ? (
        duties.length > 0 ? (
          <TodayUnits items={duties} now={now} onOpen={(unit) => inUnit(unit.id, c.openRoster)} />
        ) : (
          <Empty>Bu kurumun nöbet düzeni henüz tanımlı değil.</Empty>
        )
      ) : wide ? (
        <WideFlow flow={flow} now={now} />
      ) : flow.now || flow.next || jobCount > 0 ? (
        <PhoneFlow flow={flow} waiting={waiting} now={now} />
      ) : (
        undefinedOrder
      )}
      {phoneRail
        ? emptyPlaces.map((p) => (
            <Card key={p.id}>
              <Row title={p.title} note="Kişileri Personel sayfasından ekle" onClick={p.open} />
            </Card>
          ))
        : (wide || jobCount > 0 || emptyPlaces.length > 0) && jobSection}
      {leaveSection}
      {announceSection}
    </>
  );
};
