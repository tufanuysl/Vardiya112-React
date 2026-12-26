import type { AppSettings, NoteItem, RefRecord } from '../types';
import { isSamePersonNameTR, querySingleDayForGroup } from '../shiftEngine';

/** Kişinin o günkü nöbeti (izinli günler hariç). Bildirim planları bunu kullanır. */
export interface MyShiftOnDate {
  label: 'Sabah' | 'Gece' | '24 Saat';
  startHHMM: string;
}

function isMyLeaveNoteOnDate(note: NoteItem, iso: string, activeWorker: string): boolean {
  if (note.date !== iso) return false;
  if (note.type !== 'İzin / Rapor' && note.type !== 'Nöbet Boşa Çıkarma') return false;
  if (!note.swapMyPerson) return true;
  return Boolean(activeWorker) && isSamePersonNameTR(note.swapMyPerson, activeWorker);
}

/** Kişinin o gün izin, rapor ya da boşa çıkarma kaydı var mı? */
export function isMyLeaveOnDate(iso: string, settings: AppSettings, notes: NoteItem[]): boolean {
  const activeWorker = (settings.activeWorkerName || '').trim();
  return notes.some((n) => isMyLeaveNoteOnDate(n, iso, activeWorker));
}

export function getMyShiftOnDate(
  iso: string,
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[]
): MyShiftOnDate | null {
  const activeWorker = (settings.activeWorkerName || '').trim();
  if (notes.some((n) => isMyLeaveNoteOnDate(n, iso, activeWorker))) return null;

  const info = querySingleDayForGroup(iso, null, settings, refHistory, notes);
  if (!info.dayShift && !info.nightShift) return null;

  const is24h = Boolean(settings.is24HourSystem);
  if (is24h || (info.dayShift && info.nightShift)) {
    return {
      label: '24 Saat',
      startHHMM: is24h ? settings.shift24Start || '08:00' : settings.dayStart || '09:00',
    };
  }
  if (info.dayShift) {
    return { label: 'Sabah', startHHMM: settings.dayStart || '09:00' };
  }
  return { label: 'Gece', startHHMM: settings.nightStart || '19:00' };
}
