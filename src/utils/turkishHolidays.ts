/**
 * Türkiye Resmi Tatil Takvimi (Sabit Ulusal Bayramlar + 2024–2035 Dini Bayramlar)
 * Güvenlik ve mesai-dışı nöbet sistemlerinde resmi tatil günlerini otomatik tanır.
 */

const FIXED_TURKISH_HOLIDAYS: Record<string, string> = {
  '01-01': 'Yılbaşı',
  '04-23': '23 Nisan Ulusal Egemenlik ve Çocuk Bayramı',
  '05-01': '1 Mayıs Emek ve Dayanışma Günü',
  '05-19': "19 Mayıs Atatürk'ü Anma, Gençlik ve Spor Bayramı",
  '07-15': '15 Temmuz Demokrasi ve Millî Birlik Günü',
  '08-30': '30 Ağustos Zafer Bayramı',
  '10-29': '29 Ekim Cumhuriyet Bayramı',
};

/**
 * Diyanet resmi takvimine göre tam gün resmi tatil olan Ramazan (3 gün) ve Kurban (4 gün) Bayramları (2024–2035).
 */
const RELIGIOUS_TURKISH_HOLIDAYS: Record<string, string> = {
  // 2024
  '2024-04-10': 'Ramazan Bayramı 1. Gün',
  '2024-04-11': 'Ramazan Bayramı 2. Gün',
  '2024-04-12': 'Ramazan Bayramı 3. Gün',
  '2024-06-16': 'Kurban Bayramı 1. Gün',
  '2024-06-17': 'Kurban Bayramı 2. Gün',
  '2024-06-18': 'Kurban Bayramı 3. Gün',
  '2024-06-19': 'Kurban Bayramı 4. Gün',

  // 2025
  '2025-03-30': 'Ramazan Bayramı 1. Gün',
  '2025-03-31': 'Ramazan Bayramı 2. Gün',
  '2025-04-01': 'Ramazan Bayramı 3. Gün',
  '2025-06-06': 'Kurban Bayramı 1. Gün',
  '2025-06-07': 'Kurban Bayramı 2. Gün',
  '2025-06-08': 'Kurban Bayramı 3. Gün',
  '2025-06-09': 'Kurban Bayramı 4. Gün',

  // 2026
  '2026-03-20': 'Ramazan Bayramı 1. Gün',
  '2026-03-21': 'Ramazan Bayramı 2. Gün',
  '2026-03-22': 'Ramazan Bayramı 3. Gün',
  '2026-05-27': 'Kurban Bayramı 1. Gün',
  '2026-05-28': 'Kurban Bayramı 2. Gün',
  '2026-05-29': 'Kurban Bayramı 3. Gün',
  '2026-05-30': 'Kurban Bayramı 4. Gün',

  // 2027
  '2027-03-09': 'Ramazan Bayramı 1. Gün',
  '2027-03-10': 'Ramazan Bayramı 2. Gün',
  '2027-03-11': 'Ramazan Bayramı 3. Gün',
  '2027-05-16': 'Kurban Bayramı 1. Gün',
  '2027-05-17': 'Kurban Bayramı 2. Gün',
  '2027-05-18': 'Kurban Bayramı 3. Gün',
  '2027-05-19': 'Kurban Bayramı 4. Gün',

  // 2028
  '2028-02-26': 'Ramazan Bayramı 1. Gün',
  '2028-02-27': 'Ramazan Bayramı 2. Gün',
  '2028-02-28': 'Ramazan Bayramı 3. Gün',
  '2028-05-05': 'Kurban Bayramı 1. Gün',
  '2028-05-06': 'Kurban Bayramı 2. Gün',
  '2028-05-07': 'Kurban Bayramı 3. Gün',
  '2028-05-08': 'Kurban Bayramı 4. Gün',

  // 2029
  '2029-02-14': 'Ramazan Bayramı 1. Gün',
  '2029-02-15': 'Ramazan Bayramı 2. Gün',
  '2029-02-16': 'Ramazan Bayramı 3. Gün',
  '2029-04-24': 'Kurban Bayramı 1. Gün',
  '2029-04-25': 'Kurban Bayramı 2. Gün',
  '2029-04-26': 'Kurban Bayramı 3. Gün',
  '2029-04-27': 'Kurban Bayramı 4. Gün',

  // 2030
  '2030-02-04': 'Ramazan Bayramı 1. Gün',
  '2030-02-05': 'Ramazan Bayramı 2. Gün',
  '2030-02-06': 'Ramazan Bayramı 3. Gün',
  '2030-04-13': 'Kurban Bayramı 1. Gün',
  '2030-04-14': 'Kurban Bayramı 2. Gün',
  '2030-04-15': 'Kurban Bayramı 3. Gün',
  '2030-04-16': 'Kurban Bayramı 4. Gün',

  // 2031
  '2031-01-24': 'Ramazan Bayramı 1. Gün',
  '2031-01-25': 'Ramazan Bayramı 2. Gün',
  '2031-01-26': 'Ramazan Bayramı 3. Gün',
  '2031-04-02': 'Kurban Bayramı 1. Gün',
  '2031-04-03': 'Kurban Bayramı 2. Gün',
  '2031-04-04': 'Kurban Bayramı 3. Gün',
  '2031-04-05': 'Kurban Bayramı 4. Gün',

  // 2032
  '2032-01-13': 'Ramazan Bayramı 1. Gün',
  '2032-01-14': 'Ramazan Bayramı 2. Gün',
  '2032-01-15': 'Ramazan Bayramı 3. Gün',
  '2032-03-22': 'Kurban Bayramı 1. Gün',
  '2032-03-23': 'Kurban Bayramı 2. Gün',
  '2032-03-24': 'Kurban Bayramı 3. Gün',
  '2032-03-25': 'Kurban Bayramı 4. Gün',

  // 2033
  '2033-01-02': 'Ramazan Bayramı 1. Gün',
  '2033-01-03': 'Ramazan Bayramı 2. Gün',
  '2033-01-04': 'Ramazan Bayramı 3. Gün',
  '2033-03-11': 'Kurban Bayramı 1. Gün',
  '2033-03-12': 'Kurban Bayramı 2. Gün',
  '2033-03-13': 'Kurban Bayramı 3. Gün',
  '2033-03-14': 'Kurban Bayramı 4. Gün',
  '2033-12-22': 'Ramazan Bayramı 1. Gün',
  '2033-12-23': 'Ramazan Bayramı 2. Gün',
  '2033-12-24': 'Ramazan Bayramı 3. Gün',

  // 2034
  '2034-03-01': 'Kurban Bayramı 1. Gün',
  '2034-03-02': 'Kurban Bayramı 2. Gün',
  '2034-03-03': 'Kurban Bayramı 3. Gün',
  '2034-03-04': 'Kurban Bayramı 4. Gün',
  '2034-12-12': 'Ramazan Bayramı 1. Gün',
  '2034-12-13': 'Ramazan Bayramı 2. Gün',
  '2034-12-14': 'Ramazan Bayramı 3. Gün',

  // 2035
  '2035-02-18': 'Kurban Bayramı 1. Gün',
  '2035-02-19': 'Kurban Bayramı 2. Gün',
  '2035-02-20': 'Kurban Bayramı 3. Gün',
  '2035-02-21': 'Kurban Bayramı 4. Gün',
  '2035-12-01': 'Ramazan Bayramı 1. Gün',
  '2035-12-02': 'Ramazan Bayramı 2. Gün',
  '2035-12-03': 'Ramazan Bayramı 3. Gün',
};

const TR_WEEKDAY_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

export function getTurkishOfficialHolidayName(isoDate: string): string | null {
  if (!isoDate || isoDate.length < 10) return null;
  const clean = isoDate.slice(0, 10);
  if (RELIGIOUS_TURKISH_HOLIDAYS[clean]) {
    return RELIGIOUS_TURKISH_HOLIDAYS[clean];
  }
  const mmdd = clean.slice(5, 10);
  return FIXED_TURKISH_HOLIDAYS[mmdd] || null;
}

export function isTurkishOfficialHoliday(isoDate: string): boolean {
  return getTurkishOfficialHolidayName(isoDate) !== null;
}

export function getDayOfWeekUTC(isoDate: string): number {
  const parts = isoDate.split('-').map((v) => parseInt(v, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 1;
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay();
}

export function isWeekendISO(isoDate: string): boolean {
  const dow = getDayOfWeekUTC(isoDate);
  return dow === 0 || dow === 6;
}

export function isWeekendOrOfficialHoliday(isoDate: string): boolean {
  return isWeekendISO(isoDate) || isTurkishOfficialHoliday(isoDate);
}

export function getShortTurkishWeekday(isoDate: string): string {
  return TR_WEEKDAY_SHORT[getDayOfWeekUTC(isoDate)] || '';
}
