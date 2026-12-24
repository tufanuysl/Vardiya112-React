import React, { useMemo, useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import type { UnitLeaveRequestDoc } from '../../types';
import { isSamePersonNameTR } from '../../shiftEngine';
import type { AdminConsole } from '../BureauAdminModal';
import { RecordForm } from './RecordForm';
import { RequestDetail } from './RequestDetail';
import { dayRange, recordWord, requestLine, stagePlace, waitingText } from './tr';
import { Btn, Card, Empty, H2, LinkBtn, MoreMenu, PageTitle, Row, SearchInput, Segmented, Select, SubPage, useWide } from './ui';

interface Entry {
  id: string;
  req: UnitLeaveRequestDoc;
  /** Talep değil, çizelgeye elle girilmiş kayıt */
  isRecord: boolean;
  onDelete?: () => void;
}

const DONE_PAGE = 40;

const RequestCard: React.FC<{ title: string; line: string; note: string; selected: boolean; wide: boolean; onClick: () => void }> = ({
  title,
  line,
  note,
  selected,
  wide,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={wide ? selected : undefined}
    className={`w-full rounded-[18px] bg-ya-card text-left flex items-center gap-3 px-4 py-3.5 cursor-pointer transition ${
      wide ? `border-2 ${selected ? 'border-ya-ink' : 'border-ya-line hover:border-ya-fieldline'}` : 'border border-ya-line'
    }`}
  >
    <span className="flex-1 min-w-0 flex flex-col gap-0.5 lg:gap-0">
      <span className="text-[17px] lg:text-base font-bold leading-snug break-words">{title}</span>
      <span className="text-[15px] leading-snug break-words">{line}</span>
      {note && <span className="text-[13px] leading-snug text-ya-sub mt-0.5">{note}</span>}
    </span>
    {!wide && <ChevronRight className="w-5 h-5 shrink-0 text-ya-sub" aria-hidden="true" />}
  </button>
);

export const ApprovalsView: React.FC<{ c: AdminConsole }> = ({ c }) => {
  const wide = useWide();
  const [query, setQuery] = useState('');
  const [type, setType] = useState('ALL');
  const [shown, setShown] = useState(DONE_PAGE);
  const tab = c.approvalsTab;

  const mine = c.pendingLeaveRequests.filter((r) => {
    const p = c.permissionFor(r);
    return p.canSign && !p.isSelfBlocked;
  });
  const others = c.pendingLeaveRequests.filter((r) => !mine.includes(r));

  // Biten talepler ile çizelgeye elle girilen kayıtlar tek listede durur
  const finished = useMemo<Entry[]>(() => {
    const requests: Entry[] = c.finishedRequests.map((req) => ({ id: req.id, req, isRecord: false }));
    const records: Entry[] = c.groupedCloudNotes
      .filter((g) => c.uiContext.lockedGroupIdx === null || g.items[0]?.groupIdx === c.uiContext.lockedGroupIdx)
      .map((g) => {
        const match = requests.find(
          (e) => e.req.status === 'APPROVED' && e.req.type === g.type && e.req.startDate === g.startDate && isSamePersonNameTR(e.req.personName, g.personName)
        );
        if (match) {
          match.onDelete = () => c.confirmDeleteRecord(g);
          return null;
        }
        const req = c.recordToRequest(g);
        return { id: req.id, req, isRecord: true, onDelete: () => c.confirmDeleteRecord(g) };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);
    return [...requests, ...records].sort((a, b) => b.req.startDate.localeCompare(a.req.startDate));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.finishedRequests, c.groupedCloudNotes, c.uiContext.lockedGroupIdx, c.flatPersonnelList]);

  const found = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return finished.filter(
      ({ req }) =>
        (type === 'ALL' || req.type === type) &&
        (!q ||
          `${req.personName} ${req.swapWithPerson} ${recordWord(req)} ${req.desc} ${dayRange(req.startDate, req.endDate)}`
            .toLocaleLowerCase('tr-TR')
            .includes(q))
    );
  }, [finished, query, type]);
  const types = [...new Set(finished.map((e) => e.req.type))];

  const pendingEntries: Entry[] = [...mine, ...others].map((req) => ({ id: req.id, req, isRecord: false }));
  const all = [...pendingEntries, ...finished];
  const chosen =
    all.find((e) => e.id === c.selectedRequestId) || (wide ? (tab === 'done' ? found[0] : pendingEntries[0]) : undefined);

  const open = (id: string) => c.setSelectedRequestId(id);
  const card = (e: Entry) => (
    <RequestCard
      key={e.id}
      wide={wide}
      selected={chosen?.id === e.id}
      title={e.req.personName}
      line={requestLine(e.req)}
      note={
        tab === 'done'
          ? e.isRecord
            ? 'Çizelgeye işlendi'
            : stagePlace(e.req.status)
          : [mine.includes(e.req) ? '' : stagePlace(e.req.status), waitingText(e.req.createdAt)].filter(Boolean).join(', ')
      }
      onClick={() => open(e.id)}
    />
  );

  const doneList = (
    <>
      <SearchInput value={query} onChange={setQuery} placeholder="Ad, tarih ya da tür ara" label="Biten kayıtlarda ara" />
      {types.length > 1 && (
        <Select aria-label="Kayıt türü" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="ALL">Bütün kayıtlar</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {t === 'İzin / Rapor' ? 'İzin ve rapor' : recordWord({ type: t }).split(',')[0]}
            </option>
          ))}
        </Select>
      )}
      {found.length === 0 ? (
        <Empty>{finished.length === 0 ? 'Henüz biten talep ya da çizelge kaydı yok.' : 'Aramana uyan kayıt yok.'}</Empty>
      ) : (
        found.slice(0, shown).map(card)
      )}
      {found.length > shown && <Btn onClick={() => setShown((n) => n + DONE_PAGE)}>Daha eskileri göster</Btn>}
    </>
  );

  const titleActions = (
    <>
      {wide && (
        <Btn icon={<Plus className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={() => c.setRecordFormOpen(true)}>
          Personel adına kayıt gir
        </Btn>
      )}
      <MoreMenu
        label="Toplu işlemler"
        items={[
          c.pastDeletableRequests.length > 0 && {
            label: `Günü geçen ${c.pastDeletableRequests.length} talebi sil`,
            danger: true,
            onClick: () => c.confirmDeleteRequests(c.pastDeletableRequests),
          },
          c.deletableRequests.length > 1 && {
            label: `Bekleyen ${c.deletableRequests.length} talebi sil`,
            danger: true,
            onClick: () => c.confirmDeleteRequests(c.deletableRequests),
          },
        ]}
      />
    </>
  );

  if (c.recordFormOpen) {
    const close = () => c.setRecordFormOpen(false);
    return wide ? (
      <>
        <PageTitle actions={<Btn onClick={close}>Onaylara dön</Btn>}>Personel adına kayıt gir</PageTitle>
        <RecordForm c={c} onDone={close} />
      </>
    ) : (
      <SubPage title="Personel adına kayıt gir" onBack={close}>
        <RecordForm c={c} onDone={close} />
      </SubPage>
    );
  }

  const detail = chosen && (
    <RequestDetail
      key={chosen.id}
      c={c}
      req={chosen.req}
      wide={wide}
      isRecord={chosen.isRecord}
      onDeleteRecord={chosen.onDelete}
      onClose={() => c.setSelectedRequestId(null)}
    />
  );

  if (!wide) {
    const current = tab === 'mine' ? mine : others;
    return (
      <>
        <PageTitle actions={titleActions}>Onaylar</PageTitle>
        <Segmented
          label="Hangi talepler"
          value={tab}
          options={[
            { id: 'mine', label: `Sende${mine.length ? ` ${mine.length}` : ''}` },
            { id: 'others', label: `Başkasında${others.length ? ` ${others.length}` : ''}` },
            { id: 'done', label: 'Biten' },
          ]}
          onChange={c.setApprovalsTab}
        />
        {tab === 'done' ? (
          doneList
        ) : current.length === 0 ? (
          <Empty>{tab === 'mine' ? 'Senden onay bekleyen talep yok.' : 'Başkasının onayını bekleyen talep yok.'}</Empty>
        ) : (
          current.map((req) => card({ id: req.id, req, isRecord: false }))
        )}
        <Btn big className="mt-auto shrink-0" onClick={() => c.setRecordFormOpen(true)}>
          Personel adına kayıt gir
        </Btn>
        {detail}
      </>
    );
  }

  return (
    <>
      <PageTitle actions={titleActions}>Onaylar</PageTitle>
      <div className="flex items-start gap-6">
        <div className="w-[272px] shrink-0 flex flex-col gap-2.5">
          {tab === 'done' ? (
            <>
              <H2>Biten talepler</H2>
              {doneList}
              <LinkBtn
                className="self-start"
                onClick={() => {
                  c.setApprovalsTab('mine');
                  c.setSelectedRequestId(null);
                }}
              >
                Bekleyenlere dön
              </LinkBtn>
            </>
          ) : (
            <>
              <H2>{mine.length ? `Sende, ${mine.length} talep` : 'Sende'}</H2>
              {mine.length ? mine.map((req) => card({ id: req.id, req, isRecord: false })) : <Empty>{c.isReadOnlyPreviewMode ? 'Önizlemede onay verilemez.' : 'Bekleyen işin kalmadı.'}</Empty>}
              {others.length > 0 && (
                <>
                  <div className="h-2" />
                  <H2>Başkasında, {others.length} talep</H2>
                  {others.map((req) => card({ id: req.id, req, isRecord: false }))}
                </>
              )}
              <LinkBtn
                className="self-start"
                onClick={() => {
                  c.setApprovalsTab('done');
                  c.setSelectedRequestId(null);
                }}
              >
                Biten talepleri aç
              </LinkBtn>
            </>
          )}
        </div>
        {detail || (
          <Card className="flex-1">
            <Row title="Açık talep yok" note="Yeni talep gelince burada görünür." />
          </Card>
        )}
      </div>
    </>
  );
};
