import type { UnitAnnouncementDoc, UnitLeaveRequestDoc } from '../../types';
import { isSamePersonNameTR } from '../../shiftEngine';
import { parseAnnouncementMeta } from '../../services/institutionUnitService';
import { dayRange, leaveWord, millis, ofPerson, recordWord } from './tr';

export type ActivityKind = 'onay' | 'ret' | 'kayit' | 'duyuru' | 'talep';

export interface Activity {
  id: string;
  at: number;
  who: string;
  what: string;
  kind: ActivityKind;
}

export const ACTIVITY_WORDS: Record<ActivityKind, string> = {
  onay: 'Onaylar',
  ret: 'Retler',
  kayit: 'Çizelge kayıtları',
  duyuru: 'Duyurular',
  talep: 'Talepler',
};

const leaveOf = (desc?: string) => {
  const word = leaveWord(desc).toLocaleLowerCase('tr-TR');
  if (word === 'rapor') return 'raporunu';
  return word === 'izin' || word.endsWith(' izin') ? `${word.slice(0, -4)}iznini` : `${word}ni`;
};

const objectOf = (r: Pick<UnitLeaveRequestDoc, 'type' | 'desc' | 'personName' | 'swapWithPerson'>) => {
  if (r.type === 'İzin / Rapor') return `${ofPerson(r.personName)} ${leaveOf(r.desc)}`;
  if (r.type === 'Nöbet Değişimi') {
    return r.swapWithPerson ? `${r.personName} ile ${r.swapWithPerson} arasındaki takası` : `${ofPerson(r.personName)} takasını`;
  }
  return `${ofPerson(r.personName)} ${recordWord(r).split(',')[0].toLocaleLowerCase('tr-TR')} talebini`;
};

type RecordGroup = {
  key: string;
  type: string;
  personName: string;
  startDate: string;
  endDate: string;
  desc?: string;
  items: Array<{ createdAt?: unknown }>;
};

/** Taleplerin, onayların, çizelge kayıtlarının ve duyuruların zaman sırasına dizilmiş hali. */
export const buildActivity = (
  requests: UnitLeaveRequestDoc[],
  records: RecordGroup[],
  announcements: UnitAnnouncementDoc[]
): Activity[] => {
  const list: Activity[] = [];
  requests.forEach((r) => {
    const created = millis(r.createdAt);
    if (created) {
      list.push({ id: `t-${r.id}`, at: created, who: r.personName, what: `${recordWord(r)} istedi, ${dayRange(r.startDate, r.endDate)}`, kind: 'talep' });
    }
    Object.entries(r.approvals || {}).forEach(([stage, stamp]) => {
      const at = millis(stamp?.signedAtIso);
      if (at && stamp?.approved) list.push({ id: `o-${r.id}-${stage}`, at, who: stamp.signedBy, what: `${objectOf(r)} onayladı`, kind: 'onay' });
    });
    const updated = millis(r.updatedAt);
    if (r.status === 'REJECTED' && updated) {
      list.push({ id: `r-${r.id}`, at: updated, who: r.rejectedBy || 'Yetkili', what: `${objectOf(r)} reddetti`, kind: 'ret' });
    }
  });
  records.forEach((g) => {
    const at = millis(g.items[0]?.createdAt);
    const fromRequest = requests.some(
      (r) => r.status === 'APPROVED' && r.type === g.type && r.startDate === g.startDate && isSamePersonNameTR(r.personName, g.personName)
    );
    if (at && !fromRequest) {
      list.push({ id: `k-${g.key}`, at, who: 'Yönetici', what: `${g.personName} için ${recordWord(g).toLocaleLowerCase('tr-TR')} işledi, ${dayRange(g.startDate, g.endDate)}`, kind: 'kayit' });
    }
  });
  announcements.forEach((a) => {
    const at = millis(a.createdAt);
    if (at && !parseAnnouncementMeta(a).isGroupChange) {
      list.push({ id: `d-${a.id}`, at, who: a.authorName || 'Yönetici', what: `“${a.title}” duyurusunu yayınladı`, kind: 'duyuru' });
    }
  });
  return list.sort((a, b) => b.at - a.at);
};
