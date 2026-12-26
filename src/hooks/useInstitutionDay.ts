import { useEffect, useMemo, useState } from 'react';
import type { InstitutionUnitDoc, UnitLeaveRequestDoc, UnitRosterNoteDoc } from '../types';
import { toISODate } from '../shiftEngine';
import { watchPendingRequests, watchUnitNotes } from '../services/unitDay';

export interface InstitutionDay {
  /** Birimlerin bugün çevresindeki çizelge kayıtları */
  notes: ReadonlyMap<string, UnitRosterNoteDoc[]>;
  /** Yetkili olunan birimlerde onay bekleyen talepler */
  requests: UnitLeaveRequestDoc[];
}

const NOTHING: InstitutionDay = { notes: new Map(), requests: [] };

const put = <T,>(map: ReadonlyMap<string, T>, id: string, value: T): Map<string, T> => new Map(map).set(id, value);

/** Aynı kurumdaki bütün birimlerin bugünkü durumu. Tek birim varsa hiçbir şey okunmaz, onu zaten açık birim dinler. */
export const useInstitutionDay = ({
  units,
  requestUnits,
  enabled,
}: {
  units: InstitutionUnitDoc[];
  requestUnits: InstitutionUnitDoc[];
  enabled: boolean;
}): InstitutionDay => {
  const [todayISO, setTodayISO] = useState(() => toISODate(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => setTodayISO(toISODate(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const [notes, setNotes] = useState<ReadonlyMap<string, UnitRosterNoteDoc[]>>(NOTHING.notes);
  const [requests, setRequests] = useState<ReadonlyMap<string, UnitLeaveRequestDoc[]>>(new Map());
  const on = enabled && units.length > 1;
  const noteIds = on ? units.map((u) => u.id).sort().join('|') : '';
  const requestIds = on ? requestUnits.map((u) => u.id).sort().join('|') : '';

  useEffect(() => {
    setNotes(NOTHING.notes);
    if (!noteIds) return;
    const stops = noteIds.split('|').map((id) => watchUnitNotes(id, todayISO, (list) => setNotes((map) => put(map, id, list))));
    return () => stops.forEach((stop) => stop());
  }, [noteIds, todayISO]);

  useEffect(() => {
    setRequests(new Map());
    if (!requestIds) return;
    const stops = requestIds.split('|').map((id) => watchPendingRequests(id, (list) => setRequests((map) => put(map, id, list))));
    return () => stops.forEach((stop) => stop());
  }, [requestIds]);

  return useMemo(() => ({ notes, requests: [...requests.values()].flat() }), [notes, requests]);
};
