import React, { useMemo } from 'react';
import { ArrowLeftRight, Clock, Moon, Plus, Sun } from 'lucide-react';
import { AppSettings, NoteItem, RefRecord } from '../types';
import {
  createLocalDate,
  getEffectiveGroupMembersForShift,
  parseHM,
  toISODate,
  whoIsOnDutyAt,
} from '../shiftEngine';
import { getThemePreset } from '../themes';
import { DEFAULT_WEATHER_CITY, getProvinceByName } from '../utils/weather';

interface AdminLiveStatusPanelProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  allNotes: NoteItem[];
  activeProfileName?: string;
  dutyQueryDate: string;
  dutyQueryTime: string;
  onOpenShiftRefSettings?: () => void;
}

export const AdminLiveStatusPanel: React.FC<AdminLiveStatusPanelProps> = ({
  settings,
  refHistory,
  allNotes,
  activeProfileName,
  dutyQueryDate,
  dutyQueryTime,
  onOpenShiftRefSettings,
}) => {
  const themePreset = getThemePreset(settings.theme);
  const isLight = themePreset.isLight;
  const isSand = settings.theme === 'sand';
  const isConfigured = refHistory && refHistory.length > 0;
  const selectedCityName = getProvinceByName(settings.weatherCity || DEFAULT_WEATHER_CITY).name;

  const [h, m] = parseHM(dutyQueryTime);

  const queryDT = useMemo(() => {
    let base: Date;
    try {
      base = createLocalDate(dutyQueryDate);
    } catch {
      base = new Date();
    }
    base.setHours(h, m, 0, 0);
    return base;
  }, [dutyQueryDate, h, m]);

  const currentShifts = useMemo(
    () => whoIsOnDutyAt(queryDT, settings, refHistory),
    [queryDT, settings, refHistory]
  );
  const currentSh = currentShifts[0] || null;
  const [dayStartH] = parseHM(settings.dayStart);
  const [nightStartH] = parseHM(settings.nightStart);
  const curIsNight = currentSh
    ? currentSh.shiftType === 'AKSAM'
    : h >= nightStartH || h < dayStartH;

  const { progressFrac, remainText } = useMemo(() => {
    if (!currentSh) {
      return { progressFrac: 0, remainText: '' };
    }
    const totalMs = Math.max(1, currentSh.endDT.getTime() - currentSh.startDT.getTime());
    const elMs = queryDT.getTime() - currentSh.startDT.getTime();
    const frac = Math.min(1, Math.max(0, elMs / totalMs));
    const remMin = Math.max(0, Math.floor((currentSh.endDT.getTime() - queryDT.getTime()) / 60000));
    const remH = Math.floor(remMin / 60);
    const remM = remMin % 60;
    return {
      progressFrac: frac,
      remainText: `${remH} sa ${remM} dk kaldı`,
    };
  }, [currentSh, queryDT]);

  const activeGroupMemberItems = useMemo(() => {
    if (!currentSh) return [];
    const shiftStartISO = toISODate(currentSh.startDT);
    return getEffectiveGroupMembersForShift(
      shiftStartISO,
      currentSh.groupIdx,
      currentSh.shiftType,
      settings,
      refHistory,
      allNotes,
      activeProfileName
    ).memberItems;
  }, [currentSh, settings, refHistory, allNotes, activeProfileName]);

  const pctNum = Math.round(Math.min(100, Math.max(0, progressFrac * 100)));

  const cardSurfaceClass = isLight
    ? isSand
      ? 'bg-[#FCFBF8] border-stone-300/85 shadow-[0_1px_3px_rgba(28,25,23,0.06)]'
      : 'bg-white border-slate-200/95 shadow-[0_1px_3px_rgba(15,23,42,0.06)]'
    : `${themePreset.modalBgClass} shadow-[0_2px_8px_rgba(0,0,0,0.28)]`;

  const dividerClass = isLight
    ? isSand
      ? 'border-stone-200/90'
      : 'border-slate-200/80'
    : 'border-white/10';

  const mutedTextClass = isLight
    ? isSand
      ? 'text-stone-600'
      : 'text-slate-500'
    : 'text-slate-400';

  return (
    <div
      className={`relative w-full max-w-5xl mx-auto rounded-2xl border overflow-hidden transition-colors duration-200 ${cardSurfaceClass}`}
    >
      <div className="flex items-stretch">
        {/* Left: Authentic 112 Acil Çağrı Merkezi & Province Emblem Zone */}
        <div
          className={`w-[84px] sm:w-[96px] px-2 py-2.5 shrink-0 flex flex-col items-center justify-center border-r ${dividerClass} ${
            isLight
              ? isSand
                ? 'bg-stone-100/60'
                : 'bg-slate-50/80'
              : 'bg-white/[0.025]'
          }`}
        >
          <div className="relative z-10 -mb-1.5 px-2 py-0.5 rounded-full bg-gradient-to-b from-[#ef4444] to-[#dc2626] border border-rose-300/80 shadow-[0_1px_4px_rgba(220,38,38,0.35)] max-w-[76px] flex items-center justify-center">
            <span className="font-display text-[7.5px] sm:text-[8px] font-black tracking-wider text-white uppercase leading-none truncate">
              {selectedCityName.toLocaleUpperCase('tr-TR')}
            </span>
          </div>

          <div className="w-full max-w-[68px] rounded-[11px] overflow-hidden border-[1.5px] border-[#dc2626] shadow-[0_2px_8px_rgba(220,38,38,0.22)] flex flex-col">
            <div className="bg-gradient-to-b from-[#e11d48] via-[#dc2626] to-[#b91c1c] pt-2 pb-0.5 px-1 flex items-center justify-center">
              <span className="font-display text-[20px] sm:text-[23px] font-black leading-none tracking-tight text-white tabular-nums">
                112
              </span>
            </div>
            <div className="bg-white py-0.5 px-1 flex flex-col items-center justify-center">
              <span className="font-display text-[8.5px] sm:text-[9.5px] font-black leading-none tracking-tight text-[#dc2626]">
                ACİL
              </span>
              <span className="font-display text-[5.3px] sm:text-[5.8px] font-extrabold leading-tight tracking-tight text-[#dc2626] mt-0.5 whitespace-nowrap">
                ÇAĞRI MERKEZİ
              </span>
            </div>
          </div>
        </div>

        {/* Right: Live Group, Shift Phase, Remaining Time & On-Duty Personnel */}
        <div className="flex-1 min-w-0 px-3 sm:px-4 py-2.5 flex flex-col justify-between gap-2">
          {/* Top Row: Group Identity + Shift Type Button + Tabular Progress */}
          <div className={`flex items-center justify-between gap-2 min-w-0 pb-1.5 border-b ${dividerClass}`}>
            <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
              <span
                className={`font-display text-[13px] sm:text-[15px] font-bold tracking-tight leading-none truncate min-w-0 ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
                title={isConfigured && currentSh ? currentSh.groupName : '112'}
              >
                {isConfigured && currentSh ? currentSh.groupName : isConfigured ? '--' : '112'}
              </span>

              <button
                type="button"
                onClick={() => onOpenShiftRefSettings?.()}
                title="Vardiya Saatleri ve Referans Ayarlarını Aç"
                className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold leading-none shrink-0 inline-flex items-center gap-1 border transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 ${
                  curIsNight
                    ? isLight
                      ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-800'
                      : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-400/35 text-indigo-200'
                    : isLight
                    ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/35 text-amber-200'
                }`}
              >
                {curIsNight ? (
                  <Moon className="w-3 h-3 shrink-0" />
                ) : (
                  <Sun className="w-3 h-3 shrink-0" />
                )}
                <span>{curIsNight ? 'Gece' : 'Gündüz'}</span>
              </button>
            </div>

            {remainText ? (
              <div
                className={`text-[11px] sm:text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  isLight ? 'text-slate-700' : 'text-slate-200'
                }`}
              >
                <span className="font-mono font-bold" style={{ color: themePreset.accentHex }}>
                  %{pctNum}
                </span>
                <span className="opacity-35" aria-hidden="true">
                  ·
                </span>
                <span className="font-medium">{remainText}</span>
              </div>
            ) : null}
          </div>

          {/* Bottom Row: Clean Scannable On-Duty Personnel List */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 max-h-[52px] overflow-y-auto no-scrollbar">
            {isConfigured && activeGroupMemberItems.length > 0 ? (
              activeGroupMemberItems.map((item, idx) => {
                const isSpecial = item.isSwappedIn || item.isExtraShift || item.isIcap;
                return (
                  <span
                    key={`${item.name}-${idx}`}
                    className={`text-[11px] sm:text-xs leading-snug inline-flex items-center gap-1 ${
                      item.isSwappedIn
                        ? isLight
                          ? 'px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-900 font-semibold border border-sky-200/80'
                          : 'px-1.5 py-0.5 rounded-md bg-sky-500/15 text-sky-200 font-semibold border border-sky-400/30'
                        : item.isExtraShift
                        ? isLight
                          ? 'px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200/80'
                          : 'px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-200 font-semibold border border-emerald-400/30'
                        : item.isIcap
                        ? isLight
                          ? 'px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-900 font-semibold border border-amber-200/80'
                          : 'px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-200 font-semibold border border-amber-400/30'
                        : isLight
                        ? 'text-slate-800 font-medium'
                        : 'text-slate-100 font-medium'
                    }`}
                  >
                    {item.isSwappedIn && <ArrowLeftRight className="w-2.5 h-2.5 shrink-0" />}
                    {item.isExtraShift && <Plus className="w-2.5 h-2.5 shrink-0" />}
                    {item.isIcap && <Clock className="w-2.5 h-2.5 shrink-0" />}
                    <span>{item.name}</span>
                    {!isSpecial && idx < activeGroupMemberItems.length - 1 && (
                      <span className={`ml-1 ${mutedTextClass} opacity-45`} aria-hidden="true">
                        ·
                      </span>
                    )}
                  </span>
                );
              })
            ) : (
              <span className={`text-[11px] sm:text-xs font-medium leading-tight ${mutedTextClass}`}>
                {isConfigured
                  ? 'Bu vardiyada aktif nöbetçi personel bulunmuyor'
                  : 'Kurum vardiya kurulumu bekleniyor'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Progress Line Bar */}
      <div
        className={`absolute inset-x-0 bottom-0 h-[3px] pointer-events-none ${
          isLight ? 'bg-slate-200/85' : 'bg-white/10'
        }`}
      >
        <div
          className="h-full transition-all duration-500 ease-out"
          style={{
            width: `${pctNum}%`,
            backgroundColor: themePreset.accentHex,
          }}
        />
      </div>
    </div>
  );
};
