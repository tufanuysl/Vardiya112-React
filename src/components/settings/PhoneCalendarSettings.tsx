import React, { useState } from 'react';
import { CalendarPlus, Loader2, Trash2 } from 'lucide-react';
import type { AppSettings, NoteItem, RefRecord } from '../../types';
import {
  addMonthToPhoneCalendar,
  addNextShiftToGoogleCalendar,
} from '../../services/calendar/phoneCalendarService';
import { isVardiyaShell } from '../../services/platform/platformService';
import {
  getShellPermissionStates,
  removeShellCalendarEvents,
  supportsPhoneCalendar,
} from '../../services/platform/nativeShell';
import { CalendarFeedCard } from '../CalendarFeedCard';
import { SettingsGroup, SettingsNotice, SettingsRow } from './SettingsUi';

/** Nöbetleri telefon takvimine ekleme ve kendini güncelleyen link. */
export const PhoneCalendarSettings: React.FC<{
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  isLight: boolean;
  isSignedIn: boolean;
  onFeedback: (title: string, message: string) => void;
  onGetNewApk: () => void;
}> = ({ settings, refHistory, notes, isLight, isSignedIn, onFeedback, onGetNewApk }) => {
  const [busyMonth, setBusyMonth] = useState<number | null>(null);
  const direct = supportsPhoneCalendar();
  const needsNewApk = isVardiyaShell() && !direct;

  const addMonth = async (offset: number) => {
    if (busyMonth !== null) return;
    setBusyMonth(offset);
    try {
      const day = new Date();
      day.setDate(1);
      day.setMonth(day.getMonth() + offset);
      const res = await addMonthToPhoneCalendar({
        year: day.getFullYear(),
        month: day.getMonth() + 1,
        groupIdx: -1,
        settings,
        refHistory,
        notes,
      });
      if (res.status !== 'declined') onFeedback(res.title, res.message);
    } finally {
      setBusyMonth(null);
    }
  };

  const monthRow = (offset: number, label: string) => (
    <SettingsRow
      isLight={isLight}
      icon={
        busyMonth === offset ? <Loader2 className="w-5 h-5 animate-spin" /> : <CalendarPlus className="w-5 h-5" />
      }
      label={label}
      isAction
      disabled={busyMonth !== null}
      onClick={() => void addMonth(offset)}
    />
  );

  return (
    <div className="flex flex-col gap-5 pb-6 animate-fade-in">
      {needsNewApk ? (
        <>
          <SettingsNotice
            isLight={isLight}
            title="Tek dokunuşla eklemek için yeni APK gerekiyor"
            text="Yeni APK nöbetleri doğrudan telefonunun takvimine yazar ve takvimi açar. Üstüne kurman yeterli; kayıtların silinmez."
            actionLabel="Yeni APK'yı al"
            onAction={onGetNewApk}
          />
          <SettingsGroup isLight={isLight}>
            <SettingsRow
              isLight={isLight}
              icon={<CalendarPlus className="w-5 h-5" />}
              label="Sıradaki nöbetimi Google Takvim'e ekle"
              onClick={() => {
                if (!addNextShiftToGoogleCalendar(settings, refHistory, notes)) {
                  onFeedback('Nöbet yok', 'Önümüzdeki günlerde nöbetin görünmüyor.');
                }
              }}
            />
          </SettingsGroup>
        </>
      ) : (
        <SettingsGroup title="Telefon takvimi" isLight={isLight}>
          {monthRow(0, 'Bu ayın nöbetlerini ekle')}
          {monthRow(1, 'Gelecek ayın nöbetlerini ekle')}
          {direct && getShellPermissionStates()?.calendar === 'granted' && (
            <SettingsRow
              isLight={isLight}
              icon={<Trash2 className="w-5 h-5" />}
              label="Eklenen nöbetleri takvimden sil"
              tone="danger"
              onClick={() => {
                const ok = removeShellCalendarEvents();
                onFeedback(
                  ok ? 'Nöbetler takvimden silindi' : 'Silinemedi',
                  ok ? 'Öteki etkinliklerine dokunulmadı.' : 'Telefon takvimi isteği kabul etmedi.'
                );
              }}
            />
          )}
        </SettingsGroup>
      )}
      <CalendarFeedCard
        settings={settings}
        refHistory={refHistory}
        notes={notes}
        isLight={isLight}
        isSignedIn={isSignedIn}
        onFeedback={onFeedback}
      />
    </div>
  );
};
