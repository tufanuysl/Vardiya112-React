import React, { useMemo, useState } from 'react';
import type { AppSettings, NoteItem, RefRecord } from '../types';
import { getActiveReferenceForDate, groupLabelOf, isSecurityNwhMode, isTechnicalTeamMode, toISODate } from '../shiftEngine';
import { findCommonFreeDays } from '../utils/commonFreeDays';
import { Btn, Sheet } from './admin/ui';

const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const readable = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${DAYS[new Date(y, m - 1, d, 12).getDay()]}`;
};
const HORIZON_DAYS = 60;
const MAX_ROWS = 20;

const membersOf = (raw: string | undefined) =>
  (raw || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Ayarlar > Ortak boş günler: kişinin ve seçtiği grupların aynı anda nöbetsiz olduğu günler. */
export const CommonFreeDaysSheet: React.FC<{
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  isLight: boolean;
  onClose: () => void;
}> = ({ settings, refHistory, notes, isLight, onClose }) => {
  const [picked, setPicked] = useState<number[]>([]);
  const myGroupIdx = getActiveReferenceForDate(toISODate(new Date()), refHistory)?.myGroupIdx ?? -1;
  const supported = !isSecurityNwhMode(settings) && !isTechnicalTeamMode(settings) && refHistory.length > 0;
  const groups = Array.from({ length: settings.numGroups || 0 }, (_, g) => g).filter((g) => g !== myGroupIdx);

  const days = useMemo(
    () => (supported ? findCommonFreeDays(new Date(), HORIZON_DAYS, picked, settings, refHistory, notes) : []),
    [supported, picked, settings, refHistory, notes]
  );
  const shown = days.slice(0, MAX_ROWS);

  const toggle = (g: number) => setPicked((p) => (p.includes(g) ? p.filter((x) => x !== g) : [...p, g].sort()));

  return (
    <Sheet title="Ortak boş günler" isLight={isLight} onClose={onClose}>
      <div className="flex flex-col gap-4 text-ya-ink min-w-0">
        {!supported ? (
          <p className="text-[15px] leading-snug text-ya-sub">
            Ortak boş gün bulmak için önce nöbet düzenin tanımlı olmalı. Güvenlik ve teknik ekip düzenlerinde henüz yok.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <p className="text-[15px] leading-snug">Kiminle boş günlerini karşılaştırmak istiyorsun? Birden çok grup seçebilirsin.</p>
              <div className="flex flex-col gap-2">
                {groups.map((g) => {
                  const people = membersOf(settings.groupMembers?.[g]);
                  return (
                    <Btn
                      key={g}
                      kind={picked.includes(g) ? 'solid' : 'outline'}
                      aria-pressed={picked.includes(g)}
                      className="justify-start text-left"
                      onClick={() => toggle(g)}
                    >
                      <span className="min-w-0">
                        <b>{groupLabelOf(settings, g)}</b>
                        {people.length > 0 && <span className="font-normal"> · {people.join(', ')}</span>}
                      </span>
                    </Btn>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <h3 className="text-base font-bold">
                {picked.length === 0
                  ? `Önümüzdeki ${HORIZON_DAYS} günde boş günlerin`
                  : `Önümüzdeki ${HORIZON_DAYS} günde ${days.length} ortak boş gün`}
              </h3>
              {shown.length === 0 ? (
                <p className="text-[15px] text-ya-sub">Bu seçimle ortak boş gün çıkmadı. Bir grubu çıkarmayı dene.</p>
              ) : (
                <ul className="flex flex-col gap-1.5 text-[15px] leading-snug">
                  {shown.map((d) => {
                    const tags = [d.holiday, d.weekend ? 'hafta sonu' : '', d.afterNight ? 'sabah nöbetten çıkış var' : ''].filter(Boolean);
                    return (
                      <li key={d.iso}>
                        <b>{readable(d.iso)}</b>
                        {tags.length > 0 && <span className="text-ya-sub"> · {tags.join(', ')}</span>}
                      </li>
                    );
                  })}
                  {days.length > shown.length && <li className="text-ya-sub">ve {days.length - shown.length} gün daha</li>}
                </ul>
              )}
              <p className="text-[13px] leading-snug text-ya-sub">
                Senin izin ve takasların hesaba katılır. Seçtiğin grupların kişisel izin ve takasları görünmediği için yalnız
                grup düzenine bakılır.
              </p>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
};
