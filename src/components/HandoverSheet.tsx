import React, { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import type { AppSettings, RefRecord } from '../types';
import { addDays, toISODate } from '../shiftEngine';
import {
  acknowledgeHandoverNote,
  deleteHandoverNote,
  HandoverError,
  HandoverNote,
  saveHandoverNote,
  subscribeToHandoverNotes,
} from '../services/handoverNoteService';
import {
  findWritableHandoverShift,
  HANDOVER_TEXT_MAX,
  handoverNoteId,
  handoverShiftEnd,
  isHandoverRecent,
  type HandoverShiftType,
} from '../utils/handover';
import { Btn, Card, Empty, H2, LinkBtn, Notice, Sheet, TextArea } from './admin/ui';

interface HandoverSheetProps {
  unitId: string | null;
  currentUid: string | null;
  /** Hesap çizelgedeki bir kişiye bağlı mı? `null`: henüz okunmadı. */
  verified: boolean | null;
  /** Profildeki grup (kurallar da bunu kullanır); bilinmiyorsa -1 */
  myGroupIdx: number;
  settings: AppSettings;
  refHistory: RefRecord[];
  isLight: boolean;
  onClose: () => void;
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const dayMonth = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};
const SHIFT_WORD: Record<HandoverShiftType, string> = { GUNDUZ: 'gündüz', AKSAM: 'gece', '24': '24 saat' };

/** Ayarlar > Devir-teslim notları: çıkan grup gelen gruba not bırakır, gelen grup okur. */
export const HandoverSheet: React.FC<HandoverSheetProps> = ({
  unitId,
  currentUid,
  verified,
  myGroupIdx,
  settings,
  refHistory,
  isLight,
  onClose,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [notes, setNotes] = useState<HandoverNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  // Pencere açıkken yazma süresi dolabilir; dakikada bir yenilenir.
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(t);
  }, []);

  const fromISO = toISODate(addDays(now, -2));
  useEffect(() => {
    if (!unitId || !verified) {
      setLoading(Boolean(unitId) && verified === null);
      return undefined;
    }
    setLoading(true);
    return subscribeToHandoverNotes(
      unitId,
      fromISO,
      (list) => {
        setNotes(list);
        setLoading(false);
        setBlocked(false);
      },
      (err: HandoverError) => {
        setLoading(false);
        setBlocked(true);
        setError(err.message);
      }
    );
  }, [unitId, verified, fromISO]);

  const writable = useMemo(
    () => findWritableHandoverShift(now, myGroupIdx, settings, refHistory),
    [now, myGroupIdx, settings, refHistory]
  );
  const myNote = writable
    ? notes.find((n) => n.id === handoverNoteId(writable.shiftDate, writable.shiftType, writable.groupIdx)) || null
    : null;

  const incoming = useMemo(
    () =>
      notes
        .filter((n) => n.groupIdx !== myGroupIdx)
        .map((n) => ({ note: n, end: handoverShiftEnd(n, settings, refHistory) }))
        .filter((x) => isHandoverRecent(x.end, now))
        .sort((a, b) => (b.end?.getTime() || 0) - (a.end?.getTime() || 0)),
    [notes, myGroupIdx, settings, refHistory, now]
  );

  const groupName = (idx: number) => settings.groupNames[idx] || `${idx + 1}. Grup`;

  const save = async () => {
    if (!unitId || !writable) return;
    setBusy('save');
    setError(null);
    try {
      await saveHandoverNote(unitId, { shiftDate: writable.shiftDate, shiftType: writable.shiftType, text: draft });
      setEditing(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const run = async (id: string, job: () => Promise<void>) => {
    setBusy(id);
    setError(null);
    try {
      await job();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const composer = writable && (
    <section className="flex flex-col gap-2">
      <H2>
        Senin nöbetin: {dayMonth(writable.shiftDate)} {SHIFT_WORD[writable.shiftType]}
      </H2>
      {myNote && !editing ? (
        <Card className="p-4 flex flex-col gap-2">
          <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{myNote.text}</p>
          <p className="text-[13px] text-ya-sub">
            {myNote.authorName} yazdı{myNote.ackUids.length > 0 ? `, ${myNote.ackUids.length} kişi okudu` : ''}
          </p>
          <div className="flex gap-4">
            <LinkBtn
              onClick={() => {
                setDraft(myNote.text);
                setEditing(true);
              }}
            >
              Düzenle
            </LinkBtn>
            {myNote.authorUid === currentUid && (
              <LinkBtn onClick={() => unitId && run(myNote.id, () => deleteHandoverNote(unitId, myNote.id))}>Sil</LinkBtn>
            )}
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-2.5">
          <TextArea
            rows={4}
            maxLength={HANDOVER_TEXT_MAX}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ör. 3 numaralı kulaklık arızalı, telsiz şarjda, yeni duyuru panoda."
            aria-label="Gelen gruba devir notu"
          />
          <p className="text-[13px] leading-snug text-ya-sub">
            Hasta, arayan ya da vaka bilgisi yazma. Not aynı kurumdaki doğrulanmış personele görünür.
          </p>
          <div className="flex gap-2.5">
            {myNote && (
              <Btn className="flex-1" onClick={() => setEditing(false)}>
                Vazgeç
              </Btn>
            )}
            <Btn kind="solid" className="flex-1" busy={busy === 'save'} disabled={!draft.trim()} onClick={save}>
              {myNote ? 'Kaydet' : 'Notu bırak'}
            </Btn>
          </div>
        </div>
      )}
    </section>
  );

  return (
    <Sheet title="Devir-teslim notları" isLight={isLight} onClose={onClose} note="Çıkan grup gelen gruba kısa not bırakır.">
      {verified === false ? (
        <Notice>Kurum kaydın henüz doğrulanmamış. Yöneticin onaylayınca devir notlarını kullanabilirsin.</Notice>
      ) : !unitId ? (
        <Notice>Devir notları için bir kuruma bağlı olman gerekiyor.</Notice>
      ) : (
        <>
          {error && (
            <Notice tone="error" onClose={blocked ? undefined : () => setError(null)}>
              {error}
            </Notice>
          )}
          {!blocked && composer}
          {!blocked && (
            <section className="flex flex-col gap-2">
              <H2>Gelen notlar</H2>
              {loading ? (
                <p className="text-[15px] text-ya-sub">Yükleniyor…</p>
              ) : incoming.length === 0 ? (
                <Empty>Son 24 saatte bırakılmış not yok.</Empty>
              ) : (
                incoming.map(({ note }) => {
                  const read = Boolean(currentUid && note.ackUids.includes(currentUid));
                  return (
                    <Card key={note.id} className="p-4 flex flex-col gap-2">
                      <p className="text-[13px] font-bold text-ya-sub">
                        {groupName(note.groupIdx)}, {dayMonth(note.shiftDate)} {SHIFT_WORD[note.shiftType]} · {note.authorName}
                      </p>
                      <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{note.text}</p>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[13px] text-ya-sub">
                          {note.ackUids.length > 0 ? `${note.ackUids.length} kişi okudu` : 'Henüz okuyan yok'}
                        </span>
                        {read ? (
                          <span className="flex items-center gap-1 text-[15px] font-semibold text-ya-green">
                            <Check className="w-4 h-4" aria-hidden="true" /> Okudun
                          </span>
                        ) : (
                          <Btn busy={busy === note.id} onClick={() => unitId && run(note.id, () => acknowledgeHandoverNote(unitId, note.id))}>
                            Okudum
                          </Btn>
                        )}
                      </div>
                    </Card>
                  );
                })
              )}
            </section>
          )}
        </>
      )}
    </Sheet>
  );
};
