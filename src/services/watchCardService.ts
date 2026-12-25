import type { AppSettings, NoteItem, RefRecord } from '../types';
import { installNativeNotifications } from './notifications/shiftAlarmService';
import { hasModernShell, replaceShellAlarms } from './platform/nativeShell';
import { buildWatchCardPlan, getWatchCardEnabled, WATCH_CARD_ID_END, WATCH_CARD_ID_START } from '../utils/watchCard';

/** Nöbet başı kartlarını telefonun bildirimlerine kurar; saat bunları kendiliğinden gösterir. */
export const syncWatchCardNotifications = (settings: AppSettings, refs: RefRecord[], notes: NoteItem[]) =>
  installNativeNotifications(WATCH_CARD_ID_START, WATCH_CARD_ID_END, buildWatchCardPlan(settings, refs, notes, getWatchCardEnabled()), {
    alarm: false,
    id: 'vardiya112_watch_channel',
    name: 'Nöbet Başı Kartı',
    description: 'Nöbet başladığında bitiş saatini ve sıradaki nöbeti gösterir; akıllı saatte de görünür',
    importance: 3,
  });

/** Oturum kapanınca bu kişinin kartları telefonda kalmasın. */
export const clearWatchCardNotifications = (): void => {
  if (hasModernShell()) replaceShellAlarms(WATCH_CARD_ID_START, WATCH_CARD_ID_END, []);
};
