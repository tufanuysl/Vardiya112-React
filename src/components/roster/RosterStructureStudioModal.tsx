import React from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { InstitutionUnitDoc } from '../../types';

export interface RosterStructureStudioModalProps {
  showStructureStudio: boolean;
  setShowStructureStudio: React.Dispatch<React.SetStateAction<boolean>>;
  activeUnit?: InstitutionUnitDoc | null;
  studioSwapPick: { gIdx: number; mIdx: number } | null;
  setStudioSwapPick: React.Dispatch<React.SetStateAction<{ gIdx: number; mIdx: number } | null>>;
  studioGroupNames: string[];
  setStudioGroupNames: React.Dispatch<React.SetStateAction<string[]>>;
  studioGroupMembers: string[][];
  setStudioGroupMembers: React.Dispatch<React.SetStateAction<string[][]>>;
  studioNewPersonByGroup: Record<number, string>;
  setStudioNewPersonByGroup: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  structureSaving: boolean;
  persistRosterStructure: (
    nextGroupNames: string[],
    nextMembersByGroup: string[][],
    toastTitle: string,
    toastMsg: string
  ) => Promise<void>;
}

export const RosterStructureStudioModal: React.FC<RosterStructureStudioModalProps> = ({
  showStructureStudio,
  setShowStructureStudio,
  activeUnit,
  studioSwapPick,
  setStudioSwapPick,
  studioGroupNames,
  setStudioGroupNames,
  studioGroupMembers,
  setStudioGroupMembers,
  studioNewPersonByGroup,
  setStudioNewPersonByGroup,
  structureSaving,
  persistRosterStructure,
}) => {
  if (!showStructureStudio) return null;

  return (
    <div
      onClick={() => setShowStructureStudio(false)}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white"
      >
        {/* Studio Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 flex-shrink-0">
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
              {activeUnit
                ? `🛡️ ${activeUnit.name} — CANLI TABLO YAPISI DÜZENLEYİCİ`
                : '🛠️ YEREL TABLO GRUP & PERSONEL DÜZENLEYİCİ'}
            </div>
            <h2 className="text-sm sm:text-base font-black truncate">
              Grup Adları, Personel İsimleri, Sıralama &amp; Yer Değiştirme
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowStructureStudio(false)}
            aria-label="Kapat"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Swap Instruction Banner */}
        {studioSwapPick && (
          <div className="px-4 py-2 bg-amber-500/20 border-b border-amber-400/40 text-amber-200 text-xs font-bold flex items-center justify-between gap-2 flex-shrink-0">
            <span>
              ⇄ Yer Değiştirme Seçildi:{' '}
              <strong>{studioGroupMembers[studioSwapPick.gIdx]?.[studioSwapPick.mIdx]}</strong> —
              yerini değiştirmek istediğiniz diğer personelin <strong>⇄</strong> butonuna tıklayın.
            </span>
            <button
              type="button"
              onClick={() => setStudioSwapPick(null)}
              className="px-2 py-0.5 rounded-lg bg-slate-900 text-amber-300 text-[11px] font-extrabold cursor-pointer shrink-0"
            >
              İptal
            </button>
          </div>
        )}

        {/* Scrollable Groups & Personnel Cards */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5">
          <div className="text-[11px] text-slate-400 leading-relaxed">
            Her grubun <strong>1. sırasındaki</strong> kişi tabloda{' '}
            <span className="text-rose-400 font-bold">Kırmızı (Grup Sorumlusu)</span>,{' '}
            <strong>2. sırasındaki</strong> kişi{' '}
            <span className="text-sky-400 font-bold">Mavi (Grup Sorumlusu Yrd.)</span> olarak
            görünür. İsimleri düzenleyebilir, ↑↓ ile sırayı değiştirebilir, ⇄ ile iki kişiyi
            (farklı gruplar arasında bile) takas edebilir veya grup seçicisiyle başka gruba
            aktarabilirsiniz.
          </div>

          {studioGroupMembers.map((members, gIdx) => (
            <div
              key={`studio-grp-${gIdx}`}
              className="p-3 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-2.5"
            >
              {/* Group Name Header Input */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="px-2 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 text-[10px] font-black shrink-0">
                    GRUP {gIdx + 1}
                  </span>
                  <input
                    type="text"
                    value={studioGroupNames[gIdx] || ''}
                    onChange={(e) => {
                      const next = [...studioGroupNames];
                      next[gIdx] = e.target.value;
                      setStudioGroupNames(next);
                    }}
                    placeholder={`${gIdx + 1}. Grup`}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-extrabold outline-none focus:border-indigo-400"
                  />
                </div>
                <span className="text-[10.5px] font-bold text-slate-400 shrink-0">
                  {members.length} Personel
                </span>
              </div>

              {/* Personnel Rows */}
              <div className="space-y-1.5">
                {members.map((person, mIdx) => {
                  const isSwapSelected =
                    studioSwapPick?.gIdx === gIdx && studioSwapPick?.mIdx === mIdx;
                  return (
                    <div
                      key={`st-${gIdx}-${mIdx}`}
                      className={`p-1.5 rounded-xl border flex flex-wrap sm:flex-nowrap items-center gap-1.5 transition ${
                        isSwapSelected
                          ? 'bg-amber-500/20 border-amber-400'
                          : 'bg-slate-900/90 border-slate-800'
                      }`}
                    >
                      {/* Rank Badge */}
                      <span
                        className={`w-7 h-7 rounded-lg text-[10px] font-black flex items-center justify-center shrink-0 ${
                          mIdx === 0
                            ? 'bg-rose-600/25 border border-rose-500/50 text-rose-300'
                            : mIdx === 1
                            ? 'bg-sky-600/25 border border-sky-500/50 text-sky-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                        title={
                          mIdx === 0
                            ? 'Grup Sorumlusu (Kırmızı)'
                            : mIdx === 1
                            ? 'Grup Sorumlusu Yardımcısı (Mavi)'
                            : `${mIdx + 1}. Sıra`
                        }
                      >
                        {mIdx === 0 ? 'S1' : mIdx === 1 ? 'Y2' : mIdx + 1}
                      </span>

                      {/* Editable Name */}
                      <input
                        type="text"
                        value={person}
                        onChange={(e) => {
                          const next = studioGroupMembers.map((arr) => [...arr]);
                          next[gIdx][mIdx] = e.target.value;
                          setStudioGroupMembers(next);
                        }}
                        className="flex-1 min-w-[130px] px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none focus:border-sky-400"
                      />

                      {/* Group Transfer Dropdown */}
                      <select
                        value={gIdx}
                        onChange={(e) => {
                          const targetG = parseInt(e.target.value, 10);
                          if (targetG === gIdx) return;
                          const next = studioGroupMembers.map((arr) => [...arr]);
                          const [moved] = next[gIdx].splice(mIdx, 1);
                          if (moved) {
                            next[targetG].push(moved);
                            setStudioGroupMembers(next);
                          }
                        }}
                        className="h-7 px-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-[10.5px] font-bold outline-none cursor-pointer shrink-0"
                        title="Başka gruba aktar"
                      >
                        {studioGroupNames.map((gn, targetIdx) => (
                          <option key={`tr-${targetIdx}`} value={targetIdx}>
                            → {gn || `${targetIdx + 1}. Grup`}
                          </option>
                        ))}
                      </select>

                      {/* Action Buttons: Up, Down, Swap, Delete */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={mIdx === 0}
                          onClick={() => {
                            const next = studioGroupMembers.map((arr) => [...arr]);
                            [next[gIdx][mIdx - 1], next[gIdx][mIdx]] = [
                              next[gIdx][mIdx],
                              next[gIdx][mIdx - 1],
                            ];
                            setStudioGroupMembers(next);
                          }}
                          className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 flex items-center justify-center cursor-pointer"
                          title="Yukarı Taşı"
                          aria-label={`${person} personelini yukarı taşı`}
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          disabled={mIdx === members.length - 1}
                          onClick={() => {
                            const next = studioGroupMembers.map((arr) => [...arr]);
                            [next[gIdx][mIdx + 1], next[gIdx][mIdx]] = [
                              next[gIdx][mIdx],
                              next[gIdx][mIdx + 1],
                            ];
                            setStudioGroupMembers(next);
                          }}
                          className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 flex items-center justify-center cursor-pointer"
                          title="Aşağı Taşı"
                          aria-label={`${person} personelini aşağı taşı`}
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (!studioSwapPick) {
                              setStudioSwapPick({ gIdx, mIdx });
                              return;
                            }
                            if (studioSwapPick.gIdx === gIdx && studioSwapPick.mIdx === mIdx) {
                              setStudioSwapPick(null);
                              return;
                            }
                            const next = studioGroupMembers.map((arr) => [...arr]);
                            const tmp = next[studioSwapPick.gIdx][studioSwapPick.mIdx];
                            next[studioSwapPick.gIdx][studioSwapPick.mIdx] = next[gIdx][mIdx];
                            next[gIdx][mIdx] = tmp;
                            setStudioGroupMembers(next);
                            setStudioSwapPick(null);
                          }}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                            isSwapSelected
                              ? 'bg-amber-400 text-slate-950'
                              : studioSwapPick
                              ? 'bg-sky-600 text-white animate-pulse'
                              : 'bg-sky-950 hover:bg-sky-900 text-sky-300 border border-sky-500/30'
                          }`}
                          title="İki Kişinin Yerini Değiştir"
                          aria-label={`${person} ile yer değiştir`}
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const next = studioGroupMembers.map((arr) => [...arr]);
                            next[gIdx].splice(mIdx, 1);
                            setStudioGroupMembers(next);
                          }}
                          className="w-7 h-7 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 flex items-center justify-center cursor-pointer"
                          title="Personeli Gruptan Kaldır"
                          aria-label={`${person} personelini gruptan kaldır`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add New Person to This Group */}
              <div className="flex items-center gap-1.5 pt-1">
                <input
                  type="text"
                  value={studioNewPersonByGroup[gIdx] || ''}
                  onChange={(e) =>
                    setStudioNewPersonByGroup((prev) => ({
                      ...prev,
                      [gIdx]: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const val = (studioNewPersonByGroup[gIdx] || '').trim();
                      if (!val) return;
                      const next = studioGroupMembers.map((arr) => [...arr]);
                      next[gIdx].push(val);
                      setStudioGroupMembers(next);
                      setStudioNewPersonByGroup((prev) => ({ ...prev, [gIdx]: '' }));
                    }
                  }}
                  placeholder={`${studioGroupNames[gIdx] || `${gIdx + 1}. Grup`} için yeni personel adı ekle...`}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = (studioNewPersonByGroup[gIdx] || '').trim();
                    if (!val) return;
                    const next = studioGroupMembers.map((arr) => [...arr]);
                    next[gIdx].push(val);
                    setStudioGroupMembers(next);
                    setStudioNewPersonByGroup((prev) => ({ ...prev, [gIdx]: '' }));
                  }}
                  className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ekle</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Studio Footer Save Button */}
        <div className="px-4 py-3 border-t border-slate-800 bg-slate-950/90 flex items-center justify-between gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => setShowStructureStudio(false)}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={structureSaving}
            onClick={async () => {
              await persistRosterStructure(
                studioGroupNames,
                studioGroupMembers,
                'Tablo Grup & Personel Yapısı Kaydedildi',
                activeUnit
                  ? `${activeUnit.name} tablosundaki tüm isim, sıra ve grup değişiklikleri canlı olarak sunucuda yayınlandı.`
                  : 'Tablodaki tüm grup adları ve personel değişiklikleri kaydedildi.'
              );
              setShowStructureStudio(false);
            }}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 shadow-lg cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>
              {structureSaving
                ? 'Kaydediliyor...'
                : activeUnit
                ? 'Değişiklikleri Canlı Yayınla'
                : 'Değişiklikleri Kaydet'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
