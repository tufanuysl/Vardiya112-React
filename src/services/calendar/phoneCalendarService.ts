/**
 * Nöbetleri telefonun kendi takvimine ekler.
 * Yeni Android uygulamasında kayıtlar doğrudan yazılır ve takvim açılır; tarayıcıda takvim dosyası iner.
 */
import type { AppSettings, NoteItem, RefRecord } from '../../types';
import { buildICSContent, collectMonthShiftEvents } from '../../shiftEngine';
import { saveOrShareFile } from '../files/fileService';
import { buildGoogleCalendarShiftUrl, findNextUpcomingShiftForUser } from '../notifications/shiftAlarmService';
import { isVardiyaShell, openExternalSystemUrl } from '../platform/platformService';
import {
  getShellPermissionStates,
  openShellCalendarAt,
  requestShellPermission,
  saveShellCalendarEvents,
  supportsPhoneCalendar,
} from '../platform/nativeShell';
import { askPrivacyPrompt } from '../privacy/privacyPrompts';

export interface PhoneCalendarOutcome {
  status: 'added' | 'file' | 'empty' | 'declined' | 'needs-new-apk' | 'failed';
  title: string;
  message: string;
}

const MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

export async function addMonthToPhoneCalendar(params: {
  year: number;
  /** 1-12 */
  month: number;
  /** -1: kendi nöbetlerim, -2: tüm gruplar, 0 ve üstü: o grup */
  groupIdx: number;
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
}): Promise<PhoneCalendarOutcome> {
  const { year, month, groupIdx, settings, refHistory, notes } = params;
  const monthLabel = `${MONTHS[month - 1]} ${year}`;
  const events =
    refHistory.length > 0
      ? collectMonthShiftEvents(year, month, groupIdx, settings, refHistory, notes)
      : [];
  if (events.length === 0) {
    return { status: 'empty', title: 'Nöbet yok', message: `${monthLabel} için eklenecek nöbet görünmüyor.` };
  }
  const reminderMinutes = settings.reminderMinutesBefore || 60;

  if (isVardiyaShell() && !supportsPhoneCalendar()) {
    return {
      status: 'needs-new-apk',
      title: 'Yeni APK gerekiyor',
      message: 'Nöbetleri telefon takvimine doğrudan eklemek yeni uygulama sürümünde var. Ayarlar > Telefon takvimine ekle sayfasından alabilirsin.',
    };
  }

  if (supportsPhoneCalendar()) {
    let state = getShellPermissionStates()?.calendar;
    if (state !== 'granted') {
      if (!(await askPrivacyPrompt('calendar'))) {
        return { status: 'declined', title: 'Takvime eklenmedi', message: 'İstediğin zaman yeniden deneyebilirsin.' };
      }
      state = await requestShellPermission('calendar');
    }
    if (state === 'granted') {
      const saved = await saveShellCalendarEvents(
        groupIdx >= 0 ? `group-${groupIdx}` : groupIdx === -2 ? 'all' : 'own',
        new Date(year, month - 1, 1).getTime(),
        new Date(year, month, 1).getTime(),
        events.map((event) => ({
          start: event.start.getTime(),
          end: event.end.getTime(),
          title: event.title,
          description: event.description,
          reminderMinutes,
        }))
      );
      if (!saved) {
        return { status: 'failed', title: 'Takvime eklenemedi', message: 'Telefon takvimi kaydı kabul etmedi. Yeniden dene.' };
      }
      const now = Date.now();
      openShellCalendarAt((events.find((event) => event.end.getTime() > now) || events[0]).start.getTime());
      return {
        status: 'added',
        title: 'Telefon takvimine eklendi',
        message: `${monthLabel}: ${events.length} nöbet, ${reminderMinutes} dakika önce hatırlatmayla.`,
      };
    }
    // Takvim izni verilmedi: dosya, izin istemeyen yolla takvim uygulamasına verilir.
  }

  const res = await saveOrShareFile({
    fileName: `vardiya_${year}_${String(month).padStart(2, '0')}.ics`,
    mimeType: 'text/calendar',
    textContent: buildICSContent(year, month, groupIdx, settings, refHistory, notes, reminderMinutes),
    mode: 'download',
    title: `${monthLabel} nöbetleri`,
    text: 'Vardiya 112 takvim dosyası',
    dialogTitle: 'Takvim uygulamasıyla aç',
    preferFileOpener: true,
  });
  if (!res.ok) {
    return { status: 'failed', title: 'Takvim dosyası hazırlanamadı', message: res.error || 'Yeniden dene.' };
  }
  return res.method === 'cancelled'
    ? { status: 'declined', title: 'Takvime eklenmedi', message: 'İstediğin zaman yeniden deneyebilirsin.' }
    : { status: 'file', title: 'Takvim dosyası hazır', message: 'Dosyayı aç ve etkinlikleri kaydet.' };
}

/** Sıradaki nöbeti Google Takvim'in dolu etkinlik sayfasında açar; nöbet yoksa false döner. */
export function addNextShiftToGoogleCalendar(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[]
): boolean {
  const next = findNextUpcomingShiftForUser(settings, refHistory, notes);
  if (!next) return false;
  void openExternalSystemUrl(buildGoogleCalendarShiftUrl(next));
  return true;
}
