import React, { useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import type { AdminConsole } from '../BureauAdminModal';
import { accountLabel, type Accounts } from './accounts';
import { Btn, Card, Empty, H2, LinkBtn, MoreMenu, Notice, Row, Select } from './ui';
import { groupLabelOf } from '../../shiftEngine';

const Fold: React.FC<{ title: string; count: number; children: React.ReactNode }> = ({ title, count, children }) =>
  count > 0 ? (
    <Card>
      <details className="group">
        <summary className="min-h-13 px-4 flex items-center justify-between gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-base font-bold">
          <span>
            {title}, {count}
          </span>
          <ChevronDown className="w-5 h-5 text-ya-sub transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="border-t border-ya-line">{children}</div>
      </details>
    </Card>
  ) : null;

/** Personel > Hesap onayı */
export const AccountsPane: React.FC<{ c: AdminConsole; accounts: Accounts }> = ({ c, accounts: a }) => {
  const [picked, setPicked] = useState<Record<string, string>>({});

  if (a.unavailable) {
    return <Notice>Hesap onayı henüz kullanılamıyor. Yeni erişim kuralları yayınlanınca burası açılır.</Notice>;
  }
  if (!a.enabled) return <Notice>Hesapları yalnız süper yönetici onaylar.</Notice>;

  return (
    <div className="max-w-[860px] flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-[15px] leading-relaxed text-ya-sub">Onayladığın hesap, çizelgedeki kişiye bağlanır.</p>
        <LinkBtn onClick={() => c.navigateToSection('visibility')}>Çizelgeyi kim görür?</LinkBtn>
      </div>
      {a.bulk.length > 1 && (
        <Btn kind="green" big className="lg:self-start" disabled={Boolean(a.busyUid)} onClick={a.approveAll}>
          Eşleşen {a.bulk.length} hesabı onayla
        </Btn>
      )}

      {a.loading ? (
        <p role="status" className="min-h-14 flex items-center gap-2.5 text-[15px] text-ya-sub">
          <Loader2 className="w-5 h-5 motion-safe:animate-spin" aria-hidden="true" /> Hesaplar yükleniyor
        </p>
      ) : a.pending.length === 0 ? (
        <Empty>Onay bekleyen hesap yok. Personel uygulamaya girince talebi buraya düşer.</Empty>
      ) : (
        a.pending.map((request) => {
          const match = a.matches.get(request.uid) ?? null;
          const person = match ?? a.people[Number(picked[request.uid] || -1)] ?? null;
          return (
            <Card key={request.uid} className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
              <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                <p className="text-[17px] lg:text-base font-bold leading-snug break-words">{request.name}</p>
                <p className="text-sm text-ya-sub break-all">{accountLabel(request.email)}</p>
                {match && (
                  <p className="text-[15px] font-semibold text-ya-green leading-snug">
                    {match.unit.name} listesinde var, {groupLabelOf(match.unit, match.groupIdx)}
                  </p>
                )}
                {!request.emailVerified && (
                  <p className="text-sm font-semibold text-ya-red leading-snug">E-postası doğrulanmamış. Onaylamadan önce kişiye sor.</p>
                )}
              </div>
              {!match && (
                <label className="flex flex-col gap-1.5 lg:w-[270px] shrink-0">
                  <span className="text-[15px] lg:text-sm font-bold">Bu ad listede bulunamadı. Kim?</span>
                  <Select value={picked[request.uid] ?? ''} onChange={(e) => setPicked((prev) => ({ ...prev, [request.uid]: e.target.value }))}>
                    <option value="">Kişi seç</option>
                    {c.allUnits.map((unit) => (
                      <optgroup key={unit.id} label={unit.name}>
                        {a.freePeople
                          .filter((p) => p.unit.id === unit.id)
                          .map((p) => (
                            <option key={p.index} value={p.index}>
                              {p.name}, {groupLabelOf(p.unit, p.groupIdx)}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </Select>
                </label>
              )}
              <div className="flex gap-2.5 lg:gap-2 shrink-0">
                <Btn kind="danger" className="flex-1 lg:flex-none" disabled={Boolean(a.busyUid)} onClick={() => void a.reject(request)}>
                  Reddet
                </Btn>
                <Btn
                  kind="green"
                  className="flex-1 lg:flex-none"
                  busy={a.busyUid === request.uid}
                  disabled={!person || Boolean(a.busyUid)}
                  onClick={() => person && void a.approve(request, person)}
                >
                  Onayla
                </Btn>
              </div>
            </Card>
          );
        })
      )}

      {(a.linked.length > 0 || a.rejected.length > 0) && <H2>Sonuçlananlar</H2>}
      <Fold title="Onaylı hesaplar" count={a.linked.length}>
        {a.linked.map((account) => (
          <Row
            key={`${account.unitId}/${account.personKey}`}
            title={account.name}
            note={c.allUnits.find((u) => u.id === account.unitId)?.name}
            right={
              <LinkBtn className="text-ya-red" disabled={Boolean(a.busyUid)} onClick={() => a.revoke(account)}>
                Erişimi kaldır
              </LinkBtn>
            }
          />
        ))}
      </Fold>
      <Fold title="Reddedilenler" count={a.rejected.length}>
        {a.rejected.map((request) => (
          <Row
            key={request.uid}
            title={request.name}
            note={accountLabel(request.email)}
            right={
              <MoreMenu
                label={`${request.name} için işlemler`}
                items={[
                  { label: 'Yeniden değerlendir', onClick: () => void a.reopen(request) },
                  { label: 'Kaydı sil', danger: true, onClick: () => void a.remove(request) },
                ]}
              />
            }
          />
        ))}
      </Fold>
    </div>
  );
};
