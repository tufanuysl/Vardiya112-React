import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Megaphone } from 'lucide-react';
import type { UnitLeaveRequestDoc } from '../../types';
import { db } from '../../firebase';
import { parseAnnouncementMeta } from '../../services/institutionUnitService';
import { matchRequest, listRosterPeople } from '../../services/accessApproval';
import { checkApprovals, fetchParafs } from '../../services/paraf';
import { toISODate } from '../../shiftEngine';
import type { AdminConsole } from '../BureauAdminModal';
import { getSavedSignatureFromStorage } from '../SignaturePadBox';
import { getAdminRoleMeta, isLeaveRequestPendingStatus } from '../../utils/approvalWorkflow';
import { dayFlow, type DayFlow, type DutySlot } from './duty';
import { emptyShiftsOf, swapRestOf } from './requestImpact';
import { addDays, clock, dayMonth, fullDay, leaveWord, millis, requestWish, stagePlace, untilDay } from './tr';
import { Btn, Card, Empty, H2, IconBtn, PageTitle, Row, Select, useWide } from './ui';
import { unitNote } from './unitLabel';
import { UnitPicker } from './UnitPicker';

const paleColors: Record<DutySlot['kind'], string> = {
  day: 'bg-ya-day text-ya-dayink',
  night: 'bg-ya-night text-ya-nightink',
  full: 'bg-ya-full text-ya-fullink',
};
const strongColors: Record<DutySlot['kind'], string> = {
  day: 'bg-ya-sun text-ya-sunink',
  night: 'bg-ya-moon text-ya-moonink',
  full: 'bg-ya-whole text-ya-wholeink',
};
const railColors: Record<DutySlot['kind'], string> = { day: 'bg-ya-sun', night: 'bg-ya-moon', full: 'bg-ya-whole' };
const EMPTY_RAIL = 'bg-ya-line';

/** Bugünün saati tek başına yazılır; başka günün saatinin önüne günü gelir. */
const dayWord = (at: Date, now: Date): string => {
  const iso = toISODate(at);
  const today = toISODate(now);
  if (iso === today) return '';
  if (iso === addDays(today, -1)) return 'Dün';
  return iso === addDays(today, 1) ? 'Yarın' : dayMonth(iso);
};
const whenText = (at: Date, now: Date): string => [dayWord(at, now), clock(at)].filter(Boolean).join(' ');

/** Akıştaki bir olay: yöneticiden bir şey bekleyen talep ya da hesap */
interface Waiting {
  id: string;
  at: number;
  title: string;
  notes: string[];
  actions: React.ReactNode;
}

const Notes: React.FC<{ lines: string[] }> = ({ lines }) => (
  <>
    {lines.filter(Boolean).map((line) => (
      <p key={line} className="text-[15px] leading-snug text-ya-sub break-words">
        {line}
      </p>
    ))}
  </>
);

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
    const live = c.activeUnitLeaveRequests.find((r) => r.id === req.id);
    return (
      <p role="status" className="min-h-11 flex items-center gap-2 text-[15px] font-bold text-ya-green">
        <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span>
          {live && isLeaveRequestPendingStatus(live.status) && live.status !== req.status
            ? `Onayladın, sıra ${stagePlace(live.status).toLocaleLowerCase('tr-TR')}`
            : live?.status === 'APPROVED'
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

/* Telefon: günün akışı yukarıdan aşağı */

const Step: React.FC<{
  at: Date | null;
  now: Date;
  rail: string;
  title: string;
  notes?: string[];
  duty?: boolean;
  first?: boolean;
  last?: boolean;
  children?: React.ReactNode;
}> = ({ at, now, rail, title, notes = [], duty, first, last, children }) => {
  const day = at ? dayWord(at, now) : '';
  return (
    <li className="flex gap-3.5">
      <span className="w-[52px] shrink-0 text-right leading-snug tabular-nums">
        {day && <span className="block text-[15px] font-bold">{day}</span>}
        {at && <span className={`block ${day ? 'text-[13px] text-ya-sub' : 'text-[15px] font-bold'}`}>{clock(at)}</span>}
      </span>
      <span aria-hidden="true" className={`w-3.5 shrink-0 ${rail} ${first ? 'rounded-t-[7px]' : ''} ${last ? 'rounded-b-[7px]' : ''}`} />
      <div className={`flex-1 min-w-0 flex flex-col gap-0.5 ${last ? 'pb-1' : 'pb-6'}`}>
        <p className={`font-bold leading-snug break-words ${duty ? 'text-[19px] tracking-[-0.01em]' : 'text-[17px]'}`}>{title}</p>
        <Notes lines={notes} />
        {children && <div className="mt-2">{children}</div>}
      </div>
    </li>
  );
};

const PhoneFlow: React.FC<{ flow: DayFlow; waiting: Waiting[]; now: Date }> = ({ flow, waiting, now }) => {
  const { now: current, next, later, standby } = flow;
  const railNow = current ? railColors[current.kind] : EMPTY_RAIL;
  const dutyStart = current?.start.getTime() ?? Infinity;
  const before = waiting.filter((w) => w.at < dutyStart);
  const during = waiting.filter((w) => w.at >= dutyStart);
  const event = (w: Waiting, rail: string, first: boolean) => (
    <Step key={w.id} at={w.at ? new Date(w.at) : null} now={now} rail={rail} title={w.title} notes={w.notes} first={first}>
      {w.actions}
    </Step>
  );
  const comingSlots = [next, later].filter((s): s is DutySlot => Boolean(s));

  return (
    <ol className="max-w-[680px] flex flex-col">
      {before.map((w, i) => event(w, EMPTY_RAIL, i === 0))}
      {current && (
        <Step
          duty
          at={current.start}
          now={now}
          rail={railNow}
          title={`${current.title} nöbeti aldı`}
          notes={[current.members, standby && `İcapçı: ${standby}`]}
          first={before.length === 0}
        />
      )}
      {during.map((w) => event(w, railNow, false))}
      <li>
        <div className="flex items-center">
          <span className="w-[52px] shrink-0 text-right text-[15px] font-extrabold text-ya-red tabular-nums">{clock(now)}</span>
          <span aria-hidden="true" className={`w-3.5 h-[26px] ml-3.5 shrink-0 ${railNow} ${!current && waiting.length === 0 ? 'rounded-t-[7px]' : ''}`} />
          <span aria-hidden="true" className="flex-1 h-[3px] -ml-5 rounded-sm bg-ya-redbtn" />
          <span className="ml-2.5 text-[15px] font-bold text-ya-red">{current ? 'Şimdi' : 'Şimdi nöbette kimse yok'}</span>
        </div>
        <span aria-hidden="true" className={`block w-3.5 h-5 ml-[66px] ${railNow} ${comingSlots.length === 0 ? 'rounded-b-[7px]' : ''}`} />
      </li>
      {comingSlots.map((s, i) => (
        <Step
          duty
          key={s.key}
          at={s.start}
          now={now}
          rail={railColors[s.kind]}
          title={`${s.title} nöbeti alacak`}
          notes={[s.members]}
          last={i === comingSlots.length - 1}
        />
      ))}
    </ol>
  );
};

/* Bilgisayar: biten, süren ve gelecek nöbetler yan yana; üstteki çizgide şu an */

interface Segment {
  key: string;
  start: Date;
  end: Date;
  slot: DutySlot | null;
}
/** Nöbetler arasında boşluk varsa (hafta içi gündüzü boş güvenlik gibi) o da çizgide dar bir yer tutar. */
const toSegments = (slots: DutySlot[]): Segment[] =>
  slots.flatMap((slot, i) => {
    const before = slots[i - 1];
    const segment: Segment = { key: slot.key, start: slot.start, end: slot.end, slot };
    return before && slot.start.getTime() - before.end.getTime() > 60_000
      ? [{ key: `bos-${slot.key}`, start: before.end, end: slot.start, slot: null }, segment]
      : [segment];
  });

const WideFlow: React.FC<{ flow: DayFlow; now: Date }> = ({ flow, now }) => {
  const { prev, now: current, next, later, standby } = flow;
  const segments = toSegments([prev, current, next, later].filter((s): s is DutySlot => Boolean(s)));
  if (segments.length === 0) return <Empty>Bu birimin nöbet düzeni henüz tanımlı değil.</Empty>;

  const weight = (s: Segment) => (s.slot ? 1 : 0.55);
  const total = segments.reduce((sum, s) => sum + weight(s), 0);
  const time = now.getTime();
  let mark = 0;
  segments.forEach((s) => {
    const part = (time - s.start.getTime()) / (s.end.getTime() - s.start.getTime());
    mark += (Math.min(1, Math.max(0, part)) * weight(s) * 100) / total;
  });
  const left = `${mark}%`;
  const stateOf = (s: DutySlot) =>
    s.key === current?.key ? 'Şu an nöbette' : s.key === prev?.key ? 'Bitti' : s.key === next?.key ? 'Sonraki nöbet' : 'Ardından';

  return (
    <div className="overflow-x-auto -mx-1 px-1">
      <div className="min-w-[700px]">
        <div aria-hidden="true" className="relative h-[52px]">
          <span
            className="absolute top-0 text-[15px] font-extrabold text-ya-red whitespace-nowrap tabular-nums"
            style={{ left, transform: `translateX(-${mark < 4 ? 0 : mark > 96 ? 100 : 50}%)` }}
          >
            {clock(now)}
          </span>
          <span className="absolute inset-x-0 top-[33px] h-1.5 rounded-full bg-ya-line" />
          <span className="absolute left-0 top-[33px] h-1.5 rounded-full bg-ya-redbtn" style={{ width: left }} />
          <span className="absolute top-[26px] w-5 h-5 -ml-2.5 rounded-full border-4 border-ya-card bg-ya-redbtn shadow-[0_0_0_1px_#E11D48]" style={{ left }} />
        </div>
        <ol className="grid" style={{ gridTemplateColumns: segments.map((s) => `minmax(0,${weight(s)}fr)`).join(' ') }}>
          {segments.map((s, i) => {
            const on = s.slot && s.slot.key === current?.key;
            return (
              <li key={s.key} className={`min-w-0 flex flex-col gap-1.5 ${i < segments.length - 1 ? 'pr-1.5' : ''}`}>
                <span className="text-[15px] font-semibold text-ya-sub tabular-nums">{whenText(s.start, now)}</span>
                {s.slot ? (
                  <div
                    className={`flex-1 min-h-[210px] px-[18px] py-4 rounded-2xl flex flex-col justify-between gap-6 ${
                      s.slot.key === prev?.key || s.slot.key === later?.key ? paleColors[s.slot.kind] : strongColors[s.slot.kind]
                    }`}
                  >
                    <p className="text-[15px] font-semibold">{stateOf(s.slot)}</p>
                    <div className="min-w-0">
                      <p
                        className={`font-extrabold leading-[1.1] tracking-[-0.025em] break-words ${
                          s.slot.title.length > 18 ? 'text-xl' : on ? 'text-[34px]' : 'text-[26px]'
                        }`}
                      >
                        {s.slot.title}
                      </p>
                      {s.slot.members && <p className="mt-1.5 text-[15px] font-medium leading-relaxed break-words">{s.slot.members}</p>}
                      {on && standby && <p className="mt-1.5 text-[15px] font-medium leading-relaxed">İcapçı: {standby}</p>}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 px-3 py-4 rounded-2xl border-2 border-dashed border-ya-line text-[15px] font-semibold text-ya-sub">Nöbet yok</div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};

export const TodayView: React.FC<{ c: AdminConsole }> = ({ c }) => {
  const wide = useWide();
  const [now, setNow] = useState(() => new Date());
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const todayISO = toISODate(now);
  const { uiContext } = c;

  const minute = Math.floor(now.getTime() / 60_000);
  const flow = useMemo(
    () => dayFlow(now, c.saved),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [minute, c.saved]
  );

  // Burada onaylanan talep, sayfadan çıkılana kadar yerinde "Onayladın" yazarak kalır;
  // yoksa alttaki talebin düğmesi parmağın altına kayar.
  const [approved, setApproved] = useState<UnitLeaveRequestDoc[]>([]);
  const openRequest = (id: string) => {
    c.setSelectedRequestId(id);
    c.navigateToSection('operations', 'pending');
  };
  const mine = uiContext.canManageLeaveAndSwaps
    ? c.pendingLeaveRequests.filter((r) => {
        const p = c.permissionFor(r);
        return p.canSign && !p.isSelfBlocked && !approved.some((x) => x.id === r.id);
      })
    : [];
  // Cihazın saati geriyse kayıt gelecekte görünmesin
  const pastTime = (value: unknown) => Math.min(millis(value) ?? Infinity, now.getTime());
  const requests = [...mine, ...approved.filter((r) => r.unitId === c.activeUnit?.id)].sort((a, b) => pastTime(a.createdAt) - pastTime(b.createdAt));
  const limit = (wide ? 6 : 3) + approved.length;
  const shown = requests.length > limit ? requests.slice(0, limit - 1) : requests;
  const hiddenCount = requests.length - shown.length;

  const waiting: Waiting[] = shown.map((r) => {
    const { title, days } = requestWish(r);
    const permission = c.permissionFor(r);
    const empty = emptyShiftsOf(r, c.saved);
    const rest = swapRestOf(r, c.saved);
    const restIssue = rest.requester.length + rest.partner.length > 0;
    const hasPhoto = Boolean(r.attachmentDataUrl || r.attachmentStoragePath);
    const isApproved = approved.some((x) => x.id === r.id);
    return {
      id: r.id,
      at: pastTime(r.createdAt),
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
          quick={!restIssue && !hasPhoto && permission.canAdvanceCurrentStage !== false && !c.isReadOnlyPreviewMode}
          approved={isApproved}
          onApproved={() => setApproved((list) => [...list, r])}
          onOpen={() => openRequest(r.id)}
        />
      ),
    };
  });
  if (hiddenCount > 0) {
    waiting.push({
      id: 'daha',
      at: pastTime(requests[shown.length].createdAt),
      title: `${hiddenCount} talep daha onay bekliyor`,
      notes: [],
      actions: <Btn onClick={() => c.navigateToSection('operations', 'pending')}>Taleplere bak</Btn>,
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
    c.emptyGroupsCount > 0 && uiContext.canManagePersonnelAndGroups && uiContext.lockedGroupIdx === null
      ? {
          title: c.isPersonBasedUnit ? `${c.emptyGroupsCount} sıra boş` : `${c.emptyGroupsCount} grupta kimse yok`,
          note: 'Kişileri Personel sayfasından ekle',
          open: () => c.navigateToSection('staff'),
        }
      : null;

  const onLeave = c.groupedCloudNotes.filter((g) => g.type === 'İzin / Rapor' && g.startDate <= todayISO && g.endDate >= todayISO);
  const announcements = c.activeUnitAnnouncements.filter((a) => {
    const meta = parseAnnouncementMeta(a);
    return !meta.isGroupChange && !meta.isPersonal;
  });

  const unitButton = !wide && (
    <button
      type="button"
      onClick={() => setUnitPickerOpen(true)}
      className="md:hidden min-w-0 min-h-11 flex items-center gap-1.5 text-left cursor-pointer"
      aria-label={`Birim değiştir. Açık olan: ${c.activeUnit?.name || 'yok'}`}
    >
      <span className="text-[15px] font-semibold truncate">{c.activeUnit ? c.activeUnit.name : 'Birim seç'}</span>
      <ChevronDown className="w-[18px] h-[18px] shrink-0 text-ya-sub" aria-hidden="true" />
    </button>
  );
  const picker = unitPickerOpen && (
    <UnitPicker
      isLight={c.isLight}
      units={c.allUnits}
      activeUnit={c.activeUnit}
      onSelect={(u) => c.onSelectActiveUnit(u, u.refGroupIdx)}
      onAdd={uiContext.canManageInstitutions ? () => c.handlePrepareNewUnit() : undefined}
      onClose={() => setUnitPickerOpen(false)}
    />
  );
  const canAnnounce = uiContext.canManageSettings && Boolean(c.activeUnit);
  const writeAnnouncement = () => c.navigateToSection('announcements');

  if (!c.activeUnit) {
    return (
      <>
        {unitButton}
        <PageTitle>{fullDay(now)}</PageTitle>
        {c.allUnits.length > 0 && <H2>Hangi birimi açalım?</H2>}
        {c.allUnits.length === 0 ? (
          <Empty action={uiContext.canManageInstitutions && <Btn kind="solid" onClick={() => c.handlePrepareNewUnit()}>Birim ekle</Btn>}>
            {uiContext.canManageInstitutions ? 'Henüz birim yok. İlk birimi ekleyince nöbetler burada görünür.' : 'Görebileceğin bir birim yok.'}
          </Empty>
        ) : (
          <Card className="max-w-2xl">
            {c.allUnits.map((u) => (
              <Row key={u.id} title={u.name} note={unitNote(u)} onClick={() => c.onSelectActiveUnit(u, u.refGroupIdx)} />
            ))}
          </Card>
        )}
        {picker}
      </>
    );
  }

  const leaveSection = onLeave.length > 0 && (
    <section className="min-w-0 flex flex-col gap-2.5">
      <H2>İzinli olanlar</H2>
      <ul className="flex flex-col lg:flex-row lg:flex-wrap gap-1.5">
        {onLeave.map((g) => {
          const kind = leaveWord(g.desc);
          const text = `${g.endDate === todayISO ? 'bugün' : `${untilDay(g.endDate)} kadar`} ${
            kind === 'Rapor' || kind === 'İzin' ? 'izinli' : `${kind.toLocaleLowerCase('tr-TR').replace('izni', 'izin')}de`
          }`;
          const cls = 'w-full min-h-11 px-4 py-2.5 rounded-xl bg-ya-leave text-ya-leaveink text-left text-[15px] leading-snug break-words';
          const label = (
            <>
              <strong className="font-bold">{g.personName}</strong>, {text}
            </>
          );
          return (
            <li key={g.key} className="min-w-0">
              {uiContext.canManageLeaveAndSwaps ? (
                <button
                  type="button"
                  className={`${cls} cursor-pointer hover:brightness-95 transition`}
                  onClick={() => {
                    c.setSelectedRequestId(`saved_${g.key}`);
                    c.navigateToSection('operations', 'history');
                  }}
                >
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

  const announceSection = announcements.length > 0 && (
    <section className="min-w-0 flex flex-col gap-2.5">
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

  if (!wide) {
    return (
      <>
        <div>
          <div className="flex items-center justify-between gap-2">
            {unitButton}
            {canAnnounce && (
              <IconBtn label="Duyuru yaz" className="md:hidden ml-auto -mr-2" onClick={writeAnnouncement}>
                <Megaphone className="w-[22px] h-[22px]" aria-hidden="true" />
              </IconBtn>
            )}
          </div>
          <PageTitle
            actions={
              canAnnounce && (
                <Btn icon={<Megaphone className="w-[19px] h-[19px]" aria-hidden="true" />} className="max-md:hidden" onClick={writeAnnouncement}>
                  Duyuru yaz
                </Btn>
              )
            }
          >
            {fullDay(now)}
          </PageTitle>
          {waiting.length === 0 && uiContext.canManageLeaveAndSwaps && <p className="text-[15px] text-ya-sub">Seni bekleyen iş yok.</p>}
        </div>
        {roleSwitch}
        {flow.now || flow.next || waiting.length > 0 ? (
          <PhoneFlow flow={flow} waiting={waiting} now={now} />
        ) : (
          <Empty>Bu birimin nöbet düzeni henüz tanımlı değil.</Empty>
        )}
        {emptyPlaces && (
          <Card>
            <Row title={emptyPlaces.title} note={emptyPlaces.note} onClick={emptyPlaces.open} />
          </Card>
        )}
        {leaveSection}
        {announceSection}
        {picker}
      </>
    );
  }

  return (
    <>
      <PageTitle
        actions={
          <>
            {roleSwitch && <div className="w-[290px]">{roleSwitch}</div>}
            {canAnnounce && (
              <Btn icon={<Megaphone className="w-[19px] h-[19px]" aria-hidden="true" />} onClick={writeAnnouncement}>
                Duyuru yaz
              </Btn>
            )}
          </>
        }
      >
        {fullDay(now)}
      </PageTitle>
      <WideFlow flow={flow} now={now} />
      {(uiContext.canManageLeaveAndSwaps || waiting.length > 0 || emptyPlaces) && (
        <section className="flex flex-col gap-2.5">
          <H2>Seni bekleyenler</H2>
          {waiting.length === 0 && !emptyPlaces ? (
            <p className="text-[15px] text-ya-sub">Bekleyen işin yok.</p>
          ) : (
            <ul className="grid gap-3.5 grid-cols-[repeat(auto-fill,minmax(290px,1fr))]">
              {waiting.map((w) => (
                <li key={w.id} className="min-w-0 px-5 pt-4 pb-[18px] rounded-[20px] border border-ya-line bg-ya-card flex flex-col gap-1">
                  <p className="text-[15px] text-ya-sub">
                    {toISODate(new Date(w.at)) === todayISO ? 'Bugün ' : ''}
                    {whenText(new Date(w.at), now)}
                  </p>
                  <p className="text-lg font-bold leading-snug break-words">{w.title}</p>
                  <Notes lines={w.notes} />
                  <div className="mt-auto pt-2.5">{w.actions}</div>
                </li>
              ))}
              {emptyPlaces && (
                <li className="min-w-0 px-5 pt-4 pb-[18px] rounded-[20px] border border-ya-line bg-ya-card flex flex-col gap-1">
                  <p className="text-lg font-bold leading-snug break-words">{emptyPlaces.title}</p>
                  <Notes lines={[emptyPlaces.note]} />
                  <div className="mt-auto pt-2.5">
                    <Btn onClick={emptyPlaces.open}>Personel sayfasını aç</Btn>
                  </div>
                </li>
              )}
            </ul>
          )}
        </section>
      )}
      {leaveSection}
      {announceSection && <div className="max-w-2xl">{announceSection}</div>}
    </>
  );
};
