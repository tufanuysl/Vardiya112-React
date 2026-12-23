import { trDateFormatter } from '../shiftEngine';
import { DIRECT_LABEL } from './directApproval';

export type DelegationTone = 'approve' | 'reject' | 'leave' | 'shift';
export interface DelegationEntry {
  id: string;
  tone: DelegationTone;
  title: string;
  when: string;
  rows: Array<[label: string, value: string]>;
}

const STATUS: Record<string, string> = {
  PENDING_PARTNER: 'Karşı personelin onayı bekleniyor',
  PENDING_GS: 'Grup sorumlusu onayı bekleniyor',
  PENDING_BUREAU: 'İdari büro onayı bekleniyor',
  PENDING_DIRECTOR: 'Müdür onayı bekleniyor',
  APPROVED: 'Onaylandı, çizelgeye işlendi',
  REJECTED: 'Reddedildi',
};
const SHIFT: Record<string, string> = { GUNDUZ: 'Gündüz', AKSAM: 'Akşam' };

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** "2026-12-23 Ek Nöbet GUNDUZ" → "23.12.2026 · Ek nöbet · Gündüz" */
function describeShift(raw: string) {
  const [, day = '', kind = '', code = ''] =
    /^(\d{4}-\d\d-\d\d)?\s*(.*?)\s*(GUNDUZ|AKSAM|24|CLEAR)?$/.exec(raw) ?? [];
  const known: Record<string, string> = {
    'Ek Nöbet': 'Ek nöbet',
    '24 Saat Nöbet': '24 saat nöbet',
    'Nöbet Boşa Çıkarma': 'Nöbet boşa çıkarıldı',
  };
  // Only extra shifts have a meaningful day/evening value; the other kinds always store GUNDUZ.
  return [day && trDateFormatter(day), known[kind] ?? kind, kind === 'Ek Nöbet' ? SHIFT[code] : '']
    .filter(Boolean)
    .join(' · ');
}

/** Turns a stored delegation event or notice into plain Turkish. */
export function describeDelegation(
  id: string,
  at: Date,
  data: Record<string, unknown>,
  unitName: (id: string) => string,
  ownEmail = '',
): DelegationEntry {
  const label = text(data.label);
  const action = text(data.action);
  const tone: DelegationTone =
    action === 'reject' || label.endsWith(' reddi') ? 'reject'
      : action === 'shift' || label === 'Vardiya düzenlendi' ? 'shift'
        : action === 'leave' || label === 'İzin talebi oluşturuldu' ? 'leave'
          : 'approve';
  const stage = label.replace(/ (onayı|reddi)$/, '');
  const title =
    tone === 'shift' || tone === 'leave' ? label
      : stage === DIRECT_LABEL ? 'Müdür adına doğrudan onaylandı'
        : `${stage} adına ${tone === 'reject' ? 'reddedildi' : 'onaylandı'}`;

  const name = text(data.name);
  const subject = text(data.subject);
  const before = text(data.before);
  const after = text(data.after);
  const actor = text(data.actor);
  const unit = text(data.unitId);
  const value = (raw: string) => (tone === 'shift' ? describeShift(raw) : STATUS[raw] ?? raw);

  const rows: DelegationEntry['rows'] = [
    ['Kimin adına', name],
    [tone === 'shift' ? 'Vardiyası değişen' : 'Talep sahibi', subject === name ? '' : subject],
    ['Önceki durum', value(before)],
    [before ? 'Yeni durum' : tone === 'shift' ? 'Vardiya' : 'Durum', value(after)],
    ['Gerekçe', text(data.reason)],
    ['İşlemi yapan', actor && actor.toLowerCase() === ownEmail.toLowerCase() ? 'Siz' : actor],
    ['Kurum', unit && unitName(unit)],
  ];
  return {
    id,
    tone,
    title,
    when: at.toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    rows: rows.filter(([, v]) => v),
  };
}
