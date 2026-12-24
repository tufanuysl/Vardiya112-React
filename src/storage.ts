import { findNearestProvinceByCoords } from './utils/weather';
import {
  AppSettings,
  NoteItem,
  ProfileAvatarColor,
  ProfileGroupMatchResult,
  RefRecord,
  ShiftPresetOption,
  UserProfile,
} from './types';

export const SHIFT_PRESETS: ShiftPresetOption[] = [
  {
    id: '112_5G',
    name: '112 AÇM Klasik (10/14 · 5 Grup)',
    shortBadge: '10/14 · 5G',
    desc: '09:00-19:00 Gündüz, 48s izin, 19:00-09:00 Gece, 48s izin',
    is24HourSystem: false,
    dayStart: '09:00',
    dayEnd: '19:00',
    nightStart: '19:00',
    nightEnd: '09:00',
    shift24Start: '08:00',
    restHours: 48,
    dayRestHours: 48,
    nightRestHours: 48,
    numGroups: 5,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: '112_CLASSIC',
  },
  {
    id: 'SECURITY_NWH_4G',
    name: '112 AÇM Güvenlik (Hafta İçi Gece · HS/Tatil S-A)',
    shortBadge: 'Güvenlik · 09/18',
    desc: 'Hafta içi 18:00-09:00 gece; HS/Resmi tatilde geceden 48s sonra (uzun izinde 3 kişiyle 24s sonra) 09:00-18:00 gündüz; kısa izinde icapçı gelir, aynı anda en fazla 1 kişi izin alabilir',
    is24HourSystem: false,
    dayStart: '09:00',
    dayEnd: '18:00',
    nightStart: '18:00',
    nightEnd: '09:00',
    shift24Start: '09:00',
    restHours: 48,
    dayRestHours: 48,
    nightRestHours: 48,
    numGroups: 4,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: 'SECURITY_NWH',
  },
  {
    id: 'TECHNICAL_5_2',
    name: '112 AÇM Teknik Ekip (5 Kişilik Vardiya · 4-3-1-5-2)',
    shortBadge: 'Teknik · 5 Kişilik',
    desc: '5 kişilik 10/14 vardiya döngüsü (4→3→1→5→2 · S 09:00-19:00 / A 19:00-09:00 · 48s dinlenme); hafta içi gündüz izninde sabit personel olduğu için icaba kimse gelmez, akşam izninde o günün icapçısı (Sarı Yedek) icaba gelir',
    is24HourSystem: false,
    dayStart: '09:00',
    dayEnd: '19:00',
    nightStart: '19:00',
    nightEnd: '09:00',
    shift24Start: '08:30',
    restHours: 48,
    dayRestHours: 48,
    nightRestHours: 48,
    numGroups: 5,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: 'TECHNICAL_5_2',
  },
  {
    id: 'CUSTOM',
    name: 'Özel 112 AÇM Vardiya Düzeni',
    shortBadge: 'Özel',
    desc: 'Saatleri, grup sayısını ve dinlenme sürelerini 112 AÇM biriminize göre belirleyin',
    is24HourSystem: false,
    dayStart: '09:00',
    dayEnd: '19:00',
    nightStart: '19:00',
    nightEnd: '09:00',
    shift24Start: '08:00',
    restHours: 48,
    dayRestHours: 48,
    nightRestHours: 48,
    numGroups: 5,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: '112_CLASSIC',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  shiftPreset: '112_5G',
  dayStart: '09:00',
  dayEnd: '19:00',
  nightStart: '19:00',
  nightEnd: '09:00',
  shift24Start: '08:00',
  is24HourSystem: false,
  restHours: 48,
  dayRestHours: 48,
  nightRestHours: 48,
  numGroups: 5,
  shiftTransition: 'ALTERNATE',
  groupCycleMode: '112_CLASSIC',
  groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'],
  groupMembers: ['', '', '', '', ''],
  theme: 'dark',
  autoThemeEnabled: false,
  autoThemeDay: 'light',
  autoThemeNight: 'dark',
  defaultStartTab: 'home',
  disable3DAnimation: false,
  weatherCity: 'İstanbul',
  reminderMinutesBefore: 30,
  autoPhoneAlarmSync: true,
};

export const DEFAULT_REFS: RefRecord[] = [];

const PREF_KEY_SETTINGS = 'VARDIYA_112_SETTINGS';
const PREF_KEY_REFS = 'VARDIYA_112_REFS';
const PREF_KEY_NOTES = 'VARDIYA_112_NOTES';
const PREF_KEY_CONFIGURED = 'VARDIYA_112_CONFIGURED';
const PREF_KEY_LAST_SYNC_AT = 'VARDIYA_112_LAST_SYNC_AT';

export const loadLastSyncTimestamp = (): number | null => {
  try {
    const raw = localStorage.getItem(PREF_KEY_LAST_SYNC_AT);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
};

export const saveLastSyncTimestamp = (ts: number = Date.now()): number => {
  try {
    localStorage.setItem(PREF_KEY_LAST_SYNC_AT, String(ts));
  } catch {
    // ignore storage quota errors
  }
  return ts;
};

export const formatSyncTimeHM = (ts: number | null): string => {
  if (!ts || !Number.isFinite(ts)) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const formatTitleCaseTR = (str: string): string => {
  if (!str) return '';
  return str
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(
      (word) =>
        word.charAt(0).toLocaleUpperCase('tr-TR') +
        word.slice(1).toLocaleLowerCase('tr-TR')
    )
    .join(' ');
};

export const formatMemberListTitleCaseTR = (rawMembers: string): string => {
  if (!rawMembers) return '';
  return rawMembers
    .split(/[,;\n]+/)
    .map((entry) => formatTitleCaseTR(entry))
    .filter(Boolean)
    .join(', ');
};

export const loadStoredSettings = (): AppSettings => {
  try {
    const raw = localStorage.getItem(PREF_KEY_SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    // Eski sürümler cihazın tam konumunu yazıyordu; ilin merkezi yeter.
    if (typeof parsed.autoThemeLat === 'number' && typeof parsed.autoThemeLng === 'number') {
      const nearest = findNearestProvinceByCoords(parsed.autoThemeLat, parsed.autoThemeLng);
      parsed.autoThemeLat = nearest.lat;
      parsed.autoThemeLng = nearest.lng;
    }
    const restH = typeof parsed.restHours === 'number' ? parsed.restHours : DEFAULT_SETTINGS.restHours;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      autoThemeDay: 'light',
      autoThemeNight: 'dark',
      is24HourSystem: false,
      dayStart: parsed.dayStart || DEFAULT_SETTINGS.dayStart,
      dayEnd: parsed.dayEnd || DEFAULT_SETTINGS.dayEnd,
      nightStart: parsed.nightStart || DEFAULT_SETTINGS.nightStart,
      nightEnd: parsed.nightEnd || DEFAULT_SETTINGS.nightEnd,
      shift24Start: parsed.shift24Start || DEFAULT_SETTINGS.shift24Start,
      restHours: restH,
      dayRestHours: typeof parsed.dayRestHours === 'number' ? parsed.dayRestHours : restH,
      nightRestHours: typeof parsed.nightRestHours === 'number' ? parsed.nightRestHours : restH,
      autoPhoneAlarmSync:
        typeof parsed.autoPhoneAlarmSync === 'boolean'
          ? parsed.autoPhoneAlarmSync
          : (typeof parsed.reminderMinutesBefore === 'number' ? parsed.reminderMinutesBefore : 30) > 0,
      groupNames:
        Array.isArray(parsed.groupNames) && parsed.groupNames.length > 0
          ? parsed.groupNames
          : DEFAULT_SETTINGS.groupNames,
      groupMembers:
        Array.isArray(parsed.groupMembers) && parsed.groupMembers.length > 0
          ? parsed.groupMembers.map((m: string) => formatMemberListTitleCaseTR(m || ''))
          : DEFAULT_SETTINGS.groupMembers,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

export const saveStoredSettings = (settings: AppSettings): void => {
  try {
    localStorage.setItem(PREF_KEY_SETTINGS, JSON.stringify(settings));
  } catch (e) {
    console.error('Failed to save settings', e);
  }
};

export const loadStoredRefHistory = (): RefRecord[] => {
  try {
    const raw = localStorage.getItem(PREF_KEY_REFS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((r: any) => ({
      validFrom: r.validFrom || '1970-01-01',
      myGroupIdx: typeof r.myGroupIdx === 'number' ? r.myGroupIdx : 0,
      refDate: r.refDate || '2026-01-01',
      refType: r.refType === 'AKSAM' || r.refShiftTypeId === 'AKSAM' ? 'AKSAM' : 'GUNDUZ',
    }));
  } catch {
    return [];
  }
};

export const saveStoredRefHistory = (refs: RefRecord[]): void => {
  try {
    localStorage.setItem(PREF_KEY_REFS, JSON.stringify(refs));
  } catch (e) {
    console.error('Failed to save ref history', e);
  }
};

export const loadStoredNotes = (): NoteItem[] => {
  try {
    const raw = localStorage.getItem(PREF_KEY_NOTES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStoredNotes = (notes: NoteItem[]): void => {
  try {
    localStorage.setItem(PREF_KEY_NOTES, JSON.stringify(notes));
  } catch (e) {
    console.error('Failed to save notes', e);
  }
};

function getWorkerNotesStorageKey(workerName?: string, unitId?: string): string {
  const cleanWorker = (workerName || '')
    .trim()
    .toLocaleUpperCase('tr-TR')
    .replace(/\s+/g, '_');
  const cleanUnit = (unitId || 'DEFAULT_UNIT').trim().replace(/\s+/g, '_');
  if (!cleanWorker || cleanWorker === 'ANA_PROFILIM') {
    return `${PREF_KEY_NOTES}__${cleanUnit}__DEFAULT_WORKER`;
  }
  return `${PREF_KEY_NOTES}__${cleanUnit}__${cleanWorker}`;
}

export const loadStoredNotesForWorker = (
  workerName?: string,
  unitId?: string
): NoteItem[] => {
  const cleanWorker = (workerName || '').trim();
  const key = getWorkerNotesStorageKey(cleanWorker, unitId);
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }

    // One-time migration from legacy shared notes ONLY for notes explicitly owned by this worker
    if (cleanWorker) {
      const normTarget = cleanWorker.toLocaleUpperCase('tr-TR');
      const legacy = loadStoredNotes().filter((n) => {
        const owner = (n.swapMyPerson || '').trim().toLocaleUpperCase('tr-TR');
        const unitMatch = !unitId || !n.unitId || n.unitId === unitId;
        return Boolean(owner && owner === normTarget && unitMatch);
      });
      localStorage.setItem(key, JSON.stringify(legacy));
      return legacy;
    }
    return [];
  } catch {
    return [];
  }
};

export const saveStoredNotesForWorker = (
  notes: NoteItem[],
  workerName?: string,
  unitId?: string
): void => {
  const key = getWorkerNotesStorageKey(workerName, unitId);
  try {
    localStorage.setItem(key, JSON.stringify(notes));
  } catch (e) {
    console.error('Failed to save worker notes', e);
  }
};

export const loadStoredAuth = (): boolean => true;
export const saveStoredAuth = (_val: boolean): void => {};

export const loadStoredConfigured = (): boolean => {
  try {
    return localStorage.getItem(PREF_KEY_CONFIGURED) === 'true';
  } catch {
    return false;
  }
};

export const saveStoredConfigured = (val: boolean): void => {
  try {
    localStorage.setItem(PREF_KEY_CONFIGURED, val ? 'true' : 'false');
  } catch (e) {
    console.error('Failed to save configured', e);
  }
};

export const resetAllStorage = (): void => {
  try {
    localStorage.removeItem(PREF_KEY_SETTINGS);
    localStorage.removeItem(PREF_KEY_REFS);
    localStorage.removeItem(PREF_KEY_NOTES);
    localStorage.removeItem(PREF_KEY_CONFIGURED);
    localStorage.removeItem(PREF_KEY_PROFILES);
    localStorage.removeItem(PREF_KEY_ACTIVE_PROFILE_ID);
  } catch (e) {
    console.error('Failed to reset storage', e);
  }
};

const PREF_KEY_PROFILES = 'VARDIYA_112_PROFILES';
const PREF_KEY_ACTIVE_PROFILE_ID = 'VARDIYA_112_ACTIVE_PROFILE_ID';

export const AVATAR_COLORS: ProfileAvatarColor[] = ['emerald', 'sky', 'amber', 'rose', 'indigo'];

export const normalizeTurkishText = (str: string): string => {
  return (str || '')
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/\s+/g, ' ');
};

export const findMatchingGroupByName = (
  personName: string,
  groupMembers: string[],
  groupNames: string[]
): ProfileGroupMatchResult | null => {
  const queryNorm = normalizeTurkishText(personName);
  if (!queryNorm || queryNorm.length < 2) return null;

  const queryTokens = queryNorm.split(' ').filter((t) => t.length >= 2);
  if (queryTokens.length === 0) return null;

  let partialCandidate: ProfileGroupMatchResult | null = null;

  const totalSlots = Math.max(groupMembers.length, groupNames.length);
  for (let i = 0; i < totalSlots; i++) {
    const rawGroup = groupMembers[i] || '';
    const explicitEntries = rawGroup
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const groupTitle = (groupNames[i] || '').trim();
    const isGenericTitle =
      !groupTitle ||
      /^(\d+\s*\.?\s*(grup|gr|vardiya|ekip|küme|kume|tim|nöbet|nobet|bölük|boluk|posta)|(grup|gr|vardiya|ekip|küme|kume|tim|nöbet|nobet|posta)\s*\d+|[a-zçğıöşü]\s*(grubu|grup|vardiyası|vardiyasi|ekibi)|\d+\s*\.?)$/i.test(
        groupTitle.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim()
      );
    const entries =
      explicitEntries.length > 0
        ? explicitEntries
        : !isGenericTitle
        ? [groupTitle]
        : [];

    for (const entry of entries) {
      const entryNorm = normalizeTurkishText(entry);
      if (!entryNorm) continue;

      // 1. Exact full match
      if (entryNorm === queryNorm) {
        return {
          groupIdx: i,
          groupName: groupNames[i] || `${i + 1}. Grup`,
          matchedMemberName: entry,
          confidence: 'exact',
        };
      }

      const entryTokens = entryNorm.split(' ').filter(Boolean);

      // 2. First name or full token match (e.g. "Tufan" matches "Tufan Uysal", or "Tufan Uysal" matches "Tufan")
      const allQueryTokensInEntry = queryTokens.every((qt) =>
        entryTokens.some((et) => et === qt || (qt.length >= 3 && et.startsWith(qt)))
      );
      const allEntryTokensInQuery =
        entryTokens.length > 0 &&
        entryTokens.every((et) => queryTokens.some((qt) => qt === et));

      if (allQueryTokensInEntry || allEntryTokensInQuery) {
        if (!partialCandidate) {
          partialCandidate = {
            groupIdx: i,
            groupName: groupNames[i] || `${i + 1}. Grup`,
            matchedMemberName: entry,
            confidence: entryTokens[0] === queryTokens[0] ? 'exact' : 'partial',
          };
        }
      }
    }
  }

  return partialCandidate;
};

export const ensureMemberInGroupList = (
  memberName: string,
  targetGroupIdx: number,
  groupMembers: string[],
  numGroups: number
): string[] => {
  const cleanName = formatTitleCaseTR(memberName || '');
  const nextMembers = [...groupMembers].map((m) => formatMemberListTitleCaseTR(m || ''));
  while (nextMembers.length < numGroups) nextMembers.push('');

  if (!cleanName || targetGroupIdx < 0 || targetGroupIdx >= numGroups) {
    return nextMembers;
  }

  const targetNorm = normalizeTurkishText(cleanName);
  const currentEntries = (nextMembers[targetGroupIdx] || '')
    .split(',')
    .map((s) => formatTitleCaseTR(s))
    .filter(Boolean);

  const alreadyExists = currentEntries.some((entry) => {
    const eNorm = normalizeTurkishText(entry);
    return eNorm === targetNorm || eNorm.split(' ')[0] === targetNorm.split(' ')[0];
  });

  if (!alreadyExists) {
    currentEntries.push(cleanName);
    nextMembers[targetGroupIdx] = currentEntries.join(', ');
  }

  return nextMembers;
};

export const loadStoredProfiles = (
  currentSettings: AppSettings,
  currentRefs: RefRecord[],
  currentNotes: NoteItem[]
): UserProfile[] => {
  try {
    const raw = localStorage.getItem(PREF_KEY_PROFILES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fallback below
  }

  // Bootstrap initial default profile from existing refHistory/settings
  const initialGroupIdx = currentRefs.length > 0 ? currentRefs[0].myGroupIdx : 0;
  const firstGroupMembers = (currentSettings.groupMembers[initialGroupIdx] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const defaultName = firstGroupMembers[0] || 'Ana Profilim';

  const defaultProfile: UserProfile = {
    id: 'profile-default',
    name: defaultName,
    role: '112 Personeli',
    avatarColor: 'emerald',
    groupIdx: initialGroupIdx,
    isGroupConfirmed: currentRefs.length > 0,
    matchedSource: currentRefs.length > 0 ? 'Mevcut Kurulum' : undefined,
    refHistory: currentRefs,
    notes: currentNotes,
    createdAt: new Date().toISOString(),
  };

  return [defaultProfile];
};

export const saveStoredProfiles = (profiles: UserProfile[]): void => {
  try {
    localStorage.setItem(PREF_KEY_PROFILES, JSON.stringify(profiles));
  } catch (e) {
    console.error('Failed to save profiles', e);
  }
};

export const loadActiveProfileId = (profiles: UserProfile[]): string => {
  try {
    const savedId = localStorage.getItem(PREF_KEY_ACTIVE_PROFILE_ID);
    if (savedId && profiles.some((p) => p.id === savedId)) {
      return savedId;
    }
  } catch {
    // ignore
  }
  return profiles[0]?.id || 'profile-default';
};

export const saveActiveProfileId = (id: string): void => {
  try {
    localStorage.setItem(PREF_KEY_ACTIVE_PROFILE_ID, id);
  } catch (e) {
    console.error('Failed to save active profile id', e);
  }
};

