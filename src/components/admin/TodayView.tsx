import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Megaphone } from 'lucide-react';
import { parseAnnouncementMeta } from '../../services/institutionUnitService';
import { getTurkishOfficialHolidayName } from '../../utils/turkishHolidays';
import { matchRequest, listRosterPeople } from '../../services/accessApproval';
import { toISODate } from '../../shiftEngine';
import type { AdminConsole } from '../BureauAdminModal';
import { getAdminRoleMeta } from '../../utils/approvalWorkflow';
import { buildActivity } from './activity';
import { dutyPicture, slotsOfDay, weekOf, type DutySlot } from './duty';
import { atTime, clock, dateOf, dayMonth, fullDay, leaveWord, millis, requestLine, stampTime, untilDay, waitingText, WEEKDAYS_SHORT } from './tr';
import { Btn, Card, CountTile, Empty, H2, LinkBtn, PageTitle, Row, Select, useWide } from './ui';
import { unitNote } from './unitLabel';
import { UnitPicker } from './UnitPicker';

const slotColors: Record<DutySlot['kind'], string> = {
  day: 'bg-ya-day text-ya-dayink',
  night: 'bg-ya-night text-ya-nightink',
  full: 'bg-ya-full text-ya-fullink',
};
const slotWord: Record<DutySlot['kind'], string> = { day: 'Gündüz', night: 'Gece', full: '24 saat' };

const DutyCard: React.FC<{ c: AdminConsole; now: Date }> = ({ c, now }) => {
  const minute = Math.floor(now.getTime() / 60_000);
  const duty = useMemo(
    () => dutyPicture(now, c.saved),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [minute, c.saved]
  );
  const { now: current, next, bar, standby } = duty;
  const barStart = bar[0]?.start.getTime() ?? 0;
  const barEnd = bar[bar.length - 1]?.end.getTime() ?? 0;
  const at = barEnd > barStart ? (now.getTime() - barStart) / (barEnd - barStart) : -1;
  const showMark = at >= 0 && at <= 1;

  return (
    <Card className="px-4 pt-4 pb-3.5 lg:px-[22px] lg:pt-5 lg:pb-5 flex flex-col gap-3.5 lg:gap-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex flex-col gap-2">
          <p className={`flex items-center gap-2 text-sm lg:text-[15px] font-semibold ${current ? 'text-ya-red' : 'text-ya-sub'}`}>
            <span aria-hidden="true" className={`w-[9px] h-[9px] rounded-full ${current ? 'bg-ya-redbtn' : 'bg-ya-fieldline'}`} />
            {current ? 'Şu an nöbette' : 'Şu an nöbet yok'}
          </p>
          <p className="text-[40px] lg:text-5xl leading-none font-extrabold tracking-[-0.03em] break-words">
            {current?.title || next?.title || 'Nöbet tanımlı değil'}
          </p>
          {(current ? current.members : next) && (
            <p className="text-base lg:text-lg leading-snug">
              {current ? current.members : `${dayMonth(toISODate(next!.start))} ${clock(next!.start)} nöbetinde`}
            </p>
          )}
          {standby && <p className="text-sm text-ya-sub">İcapçı: {standby}</p>}
        </div>
        {current && next && (
          <div className="min-w-0 lg:max-w-[45%] lg:min-w-[210px] flex flex-col gap-0.5 lg:gap-1.5">
            <p className="text-sm lg:text-[15px] font-semibold text-ya-sub">
              {toISODate(next.start) === toISODate(now) ? '' : `${dayMonth(toISODate(next.start))} `}
              {atTime(next.start)} devralacak
            </p>
            <p className="text-lg lg:text-[27px] leading-tight font-bold tracking-[-0.01em] break-words">{next.title}</p>
            {next.members && <p className="text-[15px] lg:text-lg leading-snug">{next.members}</p>}
          </div>
        )}
      </div>

      {bar.length > 0 && (
        <div className="relative pt-6">
          <div className="flex gap-[3px] rounded-xl overflow-hidden">
            {bar.map((slot) => (
              <div
                key={slot.key}
                style={{ flexGrow: slot.end.getTime() - slot.start.getTime(), flexBasis: 0 }}
                className={`min-w-0 px-3 lg:px-3.5 py-2 ${slotColors[slot.kind]}`}
              >
                <p className="text-xs lg:text-[13px] font-medium leading-snug">{clock(slot.start)}</p>
                <p className="text-[15px] lg:text-base font-bold leading-snug truncate">
                  <span className="hidden sm:inline">{slotWord[slot.kind]}, </span>
                  {slot.title}
                </p>
              </div>
            ))}
          </div>
          {showMark && (
            <div className="absolute top-0 h-6" style={{ left: `${at * 100}%` }} aria-hidden="true">
              <span className="absolute left-0 top-0 w-[3px] h-6 rounded-sm bg-ya-ink" />
              <span className={`absolute top-0 text-xs lg:text-[13px] font-bold leading-[18px] ${at > 0.8 ? 'right-1.5' : 'left-2.5'}`}>{clock(now)}</span>
            </div>
          )}
        </div>
      )}
    </Card>
  );
};

const WeekCard: React.FC<{ c: AdminConsole; todayISO: string }> = ({ c, todayISO }) => {
  const week = useMemo(
    () =>
      weekOf(dateOf(todayISO)).map((iso) => ({
        iso,
        slots: slotsOfDay(iso, c.saved),
        holiday: getTurkishOfficialHolidayName(iso),
      })),
    [todayISO, c.saved]
  );
  const leaves = c.groupedCloudNotes
    .filter((g) => g.type === 'İzin / Rapor' && g.endDate >= week[0].iso && g.startDate <= week[6].iso)
    .slice(0, 5)
    .map((g) => ({
      key: g.key,
      name: g.personName,
      from: Math.max(0, week.findIndex((d) => d.iso >= g.startDate)),
      to: week.filter((d) => d.iso <= g.endDate).length - 1,
    }))
    .filter((l) => l.to >= l.from);

  return (
    <Card className="p-3 flex flex-col gap-2">
      <div className="grid grid-cols-7 gap-1">
        {week.map((d) => {
          const today = d.iso === todayISO;
          const date = dateOf(d.iso);
          return (
            <div key={d.iso} title={d.holiday || undefined} className={`min-w-0 px-1.5 pt-2 pb-2.5 rounded-xl border-2 flex flex-col gap-1.5 ${today ? 'border-ya-ink' : 'border-transparent'}`}>
              <p className={`px-0.5 text-sm leading-tight ${today ? 'font-bold' : d.holiday ? 'text-ya-red' : 'text-ya-sub'}`}>
                {WEEKDAYS_SHORT[date.getDay()]} {date.getDate()}
              </p>
              {d.slots.map((s) => (
                <p key={s.key} title={`${slotWord[s.kind]}: ${s.title}`} className={`px-1.5 py-1 rounded-lg text-[13px] font-semibold leading-tight truncate ${slotColors[s.kind]}`}>
                  {s.kind === 'day' ? 'S' : s.kind === 'night' ? 'A' : '24'} {s.title.replace(/ Grup$/, '')}
                  {/ Grup$/.test(s.title) && <span className="hidden min-[1200px]:inline"> Grup</span>}
                </p>
              ))}
            </div>
          );
        })}
      </div>
      {leaves.length > 0 && (
        <div className="grid grid-cols-7 gap-1">
          {leaves.map((l) => (
            <p
              key={l.key}
              style={{ gridColumn: `${l.from + 1} / ${l.to + 2}` }}
              title={`${l.name}, izinli`}
              className="mx-1.5 px-2.5 py-1 rounded-lg bg-ya-leave text-ya-leaveink text-[13px] font-semibold leading-snug truncate"
            >
              {l.name}, izinli
            </p>
          ))}
        </div>
      )}
    </Card>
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

  const mine = uiContext.canManageLeaveAndSwaps
    ? c.pendingLeaveRequests.filter((r) => {
        const p = c.permissionFor(r);
        return p.canSign && !p.isSelfBlocked;
      })
    : [];
  const oldest = mine.reduce<number | null>((min, r) => {
    const at = millis(r.createdAt);
    return at !== null && (min === null || at < min) ? at : min;
  }, null);

  const people = useMemo(() => listRosterPeople(c.allUnits), [c.allUnits]);
  const accountCount = c.isSuperAdmin ? c.access.pendingCount : 0;
  const matchedCount = accountCount ? (c.access.requests ?? []).filter((r) => r.status === 'PENDING' && matchRequest(r, people)).length : 0;

  const onLeave = c.groupedCloudNotes.filter((g) => g.type === 'İzin / Rapor' && g.startDate <= todayISO && g.endDate >= todayISO);
  const announcements = c.activeUnitAnnouncements.filter((a) => {
    const meta = parseAnnouncementMeta(a);
    return !meta.isGroupChange && !meta.isPersonal;
  });
  const recent = useMemo(
    () => buildActivity(c.activeUnitLeaveRequests, c.groupedCloudNotes, c.activeUnitAnnouncements).filter((a) => a.kind !== 'talep').slice(0, 5),
    [c.activeUnitLeaveRequests, c.groupedCloudNotes, c.activeUnitAnnouncements]
  );

  const openRequest = (id: string) => {
    c.setSelectedRequestId(id);
    c.navigateToSection('operations', 'pending');
  };

  const unitButton = !wide && (
    <button
      type="button"
      onClick={() => setUnitPickerOpen(true)}
      className="md:hidden self-start min-h-11 -mb-3 max-w-full flex items-center gap-1.5 text-left cursor-pointer"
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
  const announceBtn = uiContext.canManageSettings && c.activeUnit && (
    <Btn icon={<Megaphone className="w-[19px] h-[19px]" aria-hidden="true" />} big={!wide} className="shrink-0" onClick={() => c.navigateToSection('announcements')}>
      Duyuru yaz
    </Btn>
  );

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

  const todo = (
    <section className="flex flex-col gap-2.5">
      <H2>Senden beklenenler</H2>
      {mine.length === 0 && accountCount === 0 && (c.emptyGroupsCount === 0 || !uiContext.canManagePersonnelAndGroups) ? (
        <Empty>Bekleyen işin yok.</Empty>
      ) : (
        <Card>
          {wide ? (
            <>
              {mine.slice(0, 4).map((r) => (
                <Row
                  key={r.id}
                  title={r.personName}
                  note={
                    <>
                      {requestLine(r)}
                      <br />
                      {waitingText(r.createdAt)}
                    </>
                  }
                  onClick={() => openRequest(r.id)}
                />
              ))}
              {mine.length > 4 && <Row title={`${mine.length - 4} talep daha`} onClick={() => c.navigateToSection('operations', 'pending')} />}
            </>
          ) : (
            mine.length > 0 && (
              <Row
                lead={<CountTile>{mine.length}</CountTile>}
                title="İzin ve takas talebi"
                note={oldest === null ? undefined : mine.length === 1 ? waitingText(oldest) : `En eskisi: ${waitingText(oldest).toLocaleLowerCase('tr-TR')}`}
                onClick={() => c.navigateToSection('operations', 'pending')}
              />
            )
          )}
          {accountCount > 0 && (
            <Row
              lead={wide ? undefined : <CountTile>{accountCount}</CountTile>}
              title={wide ? `${accountCount} hesap onay bekliyor` : 'Hesap onayı'}
              note={matchedCount > 0 ? `${matchedCount} hesap çizelgedeki adla eşleşti` : 'Kime ait olduğunu sen seçeceksin'}
              onClick={() => c.navigateToSection('staff', 'accounts')}
            />
          )}
          {c.emptyGroupsCount > 0 && uiContext.canManagePersonnelAndGroups && uiContext.lockedGroupIdx === null && (
            <Row title={c.isPersonBasedUnit ? `${c.emptyGroupsCount} sıra boş` : `${c.emptyGroupsCount} grupta kimse yok`} note="Kişileri Personel sayfasından ekle" onClick={() => c.navigateToSection('staff')} />
          )}
        </Card>
      )}
    </section>
  );

  const leaveCard = (
    <section className="flex flex-col gap-2.5">
      <H2>Bugün izinli</H2>
      {onLeave.length === 0 ? (
        <Card>
          <Row title="Kimse yok" />
        </Card>
      ) : (
        <Card>
          {onLeave.map((g) => {
            const kind = leaveWord(g.desc);
            const group = g.items[0]?.groupIdx;
            return (
              <Row
                key={g.key}
                title={g.personName}
                note={`${!c.isPersonBasedUnit && typeof group === 'number' && group >= 0 ? `${c.groupNames[group] || `${group + 1}. Grup`}, ` : ''}${
                  g.endDate === todayISO ? 'bugün' : `${untilDay(g.endDate)} kadar`
                } ${kind === 'Rapor' || kind === 'İzin' ? 'izinli' : `${kind.toLocaleLowerCase('tr-TR').replace('izni', 'izin')}de`}`}
                onClick={
                  uiContext.canManageLeaveAndSwaps
                    ? () => {
                        c.setSelectedRequestId(`saved_${g.key}`);
                        c.navigateToSection('operations', 'history');
                      }
                    : undefined
                }
              />
            );
          })}
        </Card>
      )}
    </section>
  );

  const announceCard = announcements.length > 0 && (
    <section className="flex flex-col gap-2.5">
      <H2>Yayındaki duyuru</H2>
      <Card>
        {announcements.slice(0, 2).map((a) => {
          const at = millis(a.createdAt);
          return (
            <Row
              key={a.id}
              title={a.title}
              note={at ? `${dayMonth(toISODate(new Date(at)))}, herkese` : 'Herkese'}
              onClick={uiContext.canManageSettings ? () => c.navigateToSection('announcements') : undefined}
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
        {unitButton}
        <PageTitle>{fullDay(now)}</PageTitle>
        {roleSwitch}
        <DutyCard c={c} now={now} />
        {todo}
        {leaveCard}
        {announceCard}
        {announceBtn}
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
            {announceBtn}
          </>
        }
      >
        {fullDay(now)}
      </PageTitle>
      <div className="flex items-start gap-7">
        <div className="flex-1 min-w-0 flex flex-col gap-7">
          <DutyCard c={c} now={now} />
          <section className="flex flex-col gap-2.5">
            <H2 right={<LinkBtn onClick={c.openRoster}>Çizelgeyi aç</LinkBtn>}>Bu hafta</H2>
            <WeekCard c={c} todayISO={todayISO} />
          </section>
          {(uiContext.canManageLeaveAndSwaps || uiContext.canViewHistory) && recent.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <H2 right={uiContext.canViewHistory && <LinkBtn onClick={() => c.navigateToSection('security_data')}>Hepsini gör</LinkBtn>}>Son işlemler</H2>
              <Card>
                {recent.map((a) => (
                  <Row key={a.id} title={`${a.who}, ${a.what}`} note={stampTime(a.at)} />
                ))}
              </Card>
            </section>
          )}
        </div>
        <div className="w-[28%] min-w-[280px] max-w-[380px] shrink-0 flex flex-col gap-7">
          {todo}
          {leaveCard}
          {announceCard}
        </div>
      </div>
    </>
  );
};
