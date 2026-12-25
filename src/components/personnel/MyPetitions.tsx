import React, { useState } from 'react';
import type { NoteItem, UnitLeaveRequestDoc } from '../../types';
import { isLeaveRequestPendingStatus } from '../../utils/approvalWorkflow';
import { AnnualLeaveCard } from '../AnnualLeaveCard';
import { LeavePlanCard } from '../LeavePlanCard';
import { Btn, Card, Empty, H2, Row, Segmented, yaScope } from '../admin/ui';
import { ownRequestLine, RequestIcon, requestState } from './RecordRow';

type Filter = 'ALL' | 'LEAVE' | 'SWAP';

interface MyPetitionsProps {
  requests: UnitLeaveRequestDoc[];
  notes: NoteItem[];
  me: string;
  isLight: boolean;
  /** Yönetici önizlemesinde kişinin izin hakkı gösterilmez */
  showAllowance: boolean;
  isFirstLook: (requestId: string) => boolean;
  onOpen?: (req: UnitLeaveRequestDoc) => void;
  onNew?: () => void;
  /** Yıllık izin planı için kurum ve hesap; yoksa kart çizilmez */
  unitId?: string | null;
  uid?: string | null;
}

/** Ayarlar > Dilekçelerim: gönderilen izin ve takas talepleri. */
export const MyPetitions: React.FC<MyPetitionsProps> = ({ requests, notes, me, isLight, showAllowance, isFirstLook, onOpen, onNew, unitId, uid }) => {
  const [filter, setFilter] = useState<Filter>('ALL');
  const shown = requests.filter((r) => filter === 'ALL' || r.type === (filter === 'LEAVE' ? 'İzin / Rapor' : 'Nöbet Değişimi'));
  const waiting = shown.filter((r) => isLeaveRequestPendingStatus(r.status));
  const done = shown.filter((r) => !isLeaveRequestPendingStatus(r.status));

  const list = (items: UnitLeaveRequestDoc[]) => (
    <Card>
      {items.map((r) => (
        <Row
          key={r.id}
          lead={<RequestIcon status={r.status} />}
          title={ownRequestLine(r, me)}
          note={
            r.status === 'APPROVED' ? (
              // Onay ilk kez görülürken mühür gibi iner
              <span
                className={`inline-block mt-1 px-1.5 rounded border-2 border-ya-green text-ya-green text-xs font-extrabold tracking-wider -rotate-3 ${
                  isFirstLook(r.id) ? 'approval-stamp-in' : ''
                }`}
              >
                ONAYLANDI
              </span>
            ) : (
              requestState(r)
            )
          }
          onClick={onOpen && (() => onOpen(r))}
        />
      ))}
    </Card>
  );

  return (
    <div className={`${yaScope(isLight)} flex flex-col gap-5 pb-8`}>
      {onNew && (
        <Btn big kind="green" className="w-full lg:w-auto lg:self-start" onClick={onNew}>
          İzin ya da takas iste
        </Btn>
      )}
      {showAllowance && <AnnualLeaveCard notes={notes} leaveRequests={requests} isLight={isLight} />}
      {showAllowance && unitId && uid && <LeavePlanCard unitId={unitId} uid={uid} isLight={isLight} />}
      {requests.length > 0 && (
        <Segmented<Filter>
          label="Hangi dilekçeler?"
          value={filter}
          options={[
            { id: 'ALL', label: 'Tümü' },
            { id: 'LEAVE', label: 'İzin' },
            { id: 'SWAP', label: 'Takas' },
          ]}
          onChange={setFilter}
        />
      )}
      {shown.length === 0 && <Empty>{filter === 'LEAVE' ? 'İzin dilekçen yok.' : filter === 'SWAP' ? 'Takas dilekçen yok.' : 'Gönderdiğin dilekçe yok.'}</Empty>}
      {waiting.length > 0 && (
        <section className="flex flex-col gap-2">
          <H2>Onay bekleyenler</H2>
          {list(waiting)}
        </section>
      )}
      {done.length > 0 && (
        <section className="flex flex-col gap-2">
          <H2>Sonuçlananlar</H2>
          {list(done)}
        </section>
      )}
    </div>
  );
};
