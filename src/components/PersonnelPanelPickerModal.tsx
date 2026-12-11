import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { InstitutionUnitDoc } from '../types';
import {
  getInstitutionMeta,
  resolveSlotPersonnelList,
} from '../services/institutionUnitService';
import { isSamePersonNameTR } from '../shiftEngine';

export interface PersonnelInspectionTarget {
  unit: InstitutionUnitDoc;
  groupIdx: number;
  personName: string;
}

interface PersonnelPanelPickerModalProps {
  isOpen: boolean;
  isLight: boolean;
  accessibleUnits: InstitutionUnitDoc[];
  activeUnitId?: string;
  currentInspected?: { unitId: string; personName: string } | null;
  roleLabel: string;
  onSelectPersonnel: (target: PersonnelInspectionTarget) => void;
  onClose: () => void;
}

interface RosterPersonRow {
  key: string;
  unit: InstitutionUnitDoc;
  groupIdx: number;
  groupLabel: string;
  personName: string;
  searchIndex: string;
}

const normalizeTR = (value: string): string =>
  (value || '').trim().toLocaleLowerCase('tr-TR');

const getInitials = (fullName: string): string => {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr-TR');
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toLocaleUpperCase('tr-TR');
};

export const PersonnelPanelPickerModal: React.FC<PersonnelPanelPickerModalProps> = ({
  isOpen,
  isLight,
  accessibleUnits,
  activeUnitId,
  currentInspected,
  roleLabel,
  onSelectPersonnel,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedUnitFilter, setSelectedUnitFilter] = useState<string>('ALL');

  useEffect(() => {
    if (!isOpen) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSearchQuery('');
    if (accessibleUnits.length === 1) {
      setSelectedUnitFilter(accessibleUnits[0].id);
    } else if (
      selectedUnitFilter !== 'ALL' &&
      !accessibleUnits.some((u) => u.id === selectedUnitFilter)
    ) {
      setSelectedUnitFilter('ALL');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, accessibleUnits.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const allPersonnelRows = useMemo<RosterPersonRow[]>(() => {
    const rows: RosterPersonRow[] = [];
    for (const unit of accessibleUnits) {
      const numGroups = Math.max(
        unit.numGroups || 0,
        (unit.groupNames || []).length,
        (unit.groupMembers || []).length
      );
      const seenInUnit = new Set<string>();
      for (let g = 0; g < numGroups; g++) {
        const rawGroupName = (unit.groupNames?.[g] || '').trim();
        const members = resolveSlotPersonnelList(rawGroupName, unit.groupMembers?.[g]);
        for (const person of members) {
          const cleanName = person.trim();
          if (!cleanName) continue;
          const dedupeKey = normalizeTR(cleanName);
          if (seenInUnit.has(dedupeKey)) continue;
          seenInUnit.add(dedupeKey);

          const groupLabel =
            rawGroupName && !isSamePersonNameTR(rawGroupName, cleanName)
              ? rawGroupName
              : `${g + 1}. Sıra`;

          rows.push({
            key: `${unit.id}__${g}__${dedupeKey}`,
            unit,
            groupIdx: g,
            groupLabel,
            personName: cleanName,
            searchIndex: normalizeTR(
              `${cleanName} ${unit.name} ${unit.city || ''} ${unit.unitCode || ''} ${groupLabel}`
            ),
          });
        }
      }
    }
    return rows;
  }, [accessibleUnits]);

  const filteredSections = useMemo(() => {
    const q = normalizeTR(searchQuery);
    const filtered = allPersonnelRows.filter((row) => {
      if (selectedUnitFilter !== 'ALL' && row.unit.id !== selectedUnitFilter) {
        return false;
      }
      if (!q) return true;
      return row.searchIndex.includes(q);
    });

    const map = new Map<string, { unit: InstitutionUnitDoc; rows: RosterPersonRow[] }>();
    for (const row of filtered) {
      const existing = map.get(row.unit.id);
      if (existing) {
        existing.rows.push(row);
      } else {
        map.set(row.unit.id, { unit: row.unit, rows: [row] });
      }
    }

    // Keep currently active unit first for convenience when viewing all units
    const sections = Array.from(map.values());
    if (activeUnitId && selectedUnitFilter === 'ALL') {
      sections.sort((a, b) => {
        if (a.unit.id === activeUnitId) return -1;
        if (b.unit.id === activeUnitId) return 1;
        return a.unit.name.localeCompare(b.unit.name, 'tr');
      });
    }
    return sections;
  }, [allPersonnelRows, searchQuery, selectedUnitFilter, activeUnitId]);

  const filteredCount = useMemo(
    () => filteredSections.reduce((acc, s) => acc + s.rows.length, 0),
    [filteredSections]
  );

  if (!isOpen) return null;

  const surfaceCls = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0b1120] border-slate-800 text-slate-100';
  const subtleBorder = isLight ? 'border-slate-200/90' : 'border-slate-800/90';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-fade-in cursor-pointer"
      role="dialog"
      aria-modal="true"
      aria-label="Personel Bireysel Paneline Gir"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl h-[86vh] max-h-[720px] rounded-2xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden cursor-default ${surfaceCls}`}
      >
        {/* Header */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${subtleBorder}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isLight
                  ? 'bg-indigo-100 text-indigo-700'
                  : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
              }`}
            >
              <UserCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-extrabold tracking-tight truncate">
                Personel Bireysel Paneline Gir
              </h2>
              <p className={`text-[11px] sm:text-xs truncate ${mutedText}`}>
                {roleLabel} yetkisi · {accessibleUnits.length} kurum · {allPersonnelRows.length} kayıtlı personel
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
              isLight
                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
            title="Kapat"
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Institution Filter Bar */}
        <div
          className={`px-4 sm:px-5 py-3 border-b shrink-0 grid grid-cols-1 sm:grid-cols-[1fr_230px] gap-2.5 ${subtleBorder} ${
            isLight ? 'bg-slate-50/75' : 'bg-slate-950/45'
          }`}
        >
          <div className="relative">
            <Search
              className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${mutedText}`}
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Personel adı, kurum, il veya grup ara..."
              className={`w-full h-10 pl-9 pr-9 rounded-xl border text-xs sm:text-sm font-medium outline-none transition ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                  : 'bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-indigo-400'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className={`w-7 h-7 rounded-lg flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer ${
                  isLight
                    ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                    : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800'
                }`}
                aria-label="Aramayı temizle"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="relative">
            <Building2
              className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                isLight ? 'text-indigo-600' : 'text-indigo-400'
              }`}
              aria-hidden="true"
            />
            <select
              aria-label="Kurum Filtresi"
              value={selectedUnitFilter}
              onChange={(e) => setSelectedUnitFilter(e.target.value)}
              className={`w-full h-10 pl-8 pr-3 rounded-xl border text-xs font-semibold outline-none truncate cursor-pointer transition ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-800 focus:border-indigo-500'
                  : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-indigo-400'
              }`}
            >
              {accessibleUnits.length > 1 && (
                <option value="ALL">Tüm Kurumlar ({accessibleUnits.length})</option>
              )}
              {accessibleUnits.map((u) => {
                const meta = getInstitutionMeta(u.institutionType);
                return (
                  <option key={u.id} value={u.id}>
                    [{meta.shortLabel}] {u.name} · {u.city}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Personnel List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3 space-y-4">
          {filteredSections.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <div
                className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
                  isLight ? 'bg-slate-100 text-slate-400' : 'bg-slate-900 text-slate-500'
                }`}
              >
                <Users className="w-6 h-6" />
              </div>
              <div className="text-sm font-bold">Eşleşen kayıtlı personel bulunamadı</div>
              <p className={`text-xs max-w-xs mx-auto ${mutedText}`}>
                Arama metnini veya seçili kurum filtresini değiştirerek tekrar deneyin.
              </p>
            </div>
          ) : (
            filteredSections.map(({ unit, rows }) => {
              const meta = getInstitutionMeta(unit.institutionType);
              return (
                <section key={unit.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${
                          isLight
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                        }`}
                      >
                        {meta.shortLabel}
                      </span>
                      <h3 className="text-xs font-extrabold truncate">
                        {unit.name}
                        {unit.city ? (
                          <span className={`font-medium ${mutedText}`}> · {unit.city}</span>
                        ) : null}
                      </h3>
                    </div>
                    <span
                      className={`text-[11px] font-mono tabular-nums shrink-0 ${mutedText}`}
                    >
                      {rows.length} kişi
                    </span>
                  </div>

                  <div
                    className={`rounded-2xl border divide-y overflow-hidden ${
                      isLight
                        ? 'border-slate-200/90 divide-slate-100 bg-white'
                        : 'border-slate-800/90 divide-slate-800/70 bg-slate-900/45'
                    }`}
                  >
                    {rows.map((row) => {
                      const isCurrent = Boolean(
                        currentInspected &&
                          currentInspected.unitId === row.unit.id &&
                          isSamePersonNameTR(currentInspected.personName, row.personName)
                      );
                      return (
                        <button
                          key={row.key}
                          type="button"
                          onClick={() => {
                            if (document.activeElement instanceof HTMLElement) {
                              document.activeElement.blur();
                            }
                            onSelectPersonnel({
                              unit: row.unit,
                              groupIdx: row.groupIdx,
                              personName: row.personName,
                            });
                          }}
                          className={`w-full px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                            isCurrent
                              ? isLight
                                ? 'bg-indigo-50/90'
                                : 'bg-indigo-500/15'
                              : isLight
                              ? 'hover:bg-slate-50 active:bg-slate-100'
                              : 'hover:bg-slate-800/60 active:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 ${
                                isCurrent
                                  ? 'bg-indigo-600 text-white'
                                  : isLight
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-slate-800 text-slate-200'
                              }`}
                            >
                              {getInitials(row.personName)}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-bold truncate">
                                {row.personName}
                              </div>
                              <div className={`text-[11px] truncate ${mutedText}`}>
                                {row.groupLabel}
                              </div>
                            </div>
                          </div>

                          {isCurrent ? (
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${
                                isLight
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Açık</span>
                            </span>
                          ) : (
                            <span
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition ${
                                isLight
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/35'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Panele Gir</span>
                              <ArrowRight className="w-3 h-3 hidden sm:inline" aria-hidden="true" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>

        {/* Footer info */}
        <div
          className={`px-4 sm:px-5 py-2.5 border-t flex items-center justify-between gap-2 text-[11px] shrink-0 ${subtleBorder} ${mutedText}`}
        >
          <span>
            Gösterilen: <strong className={isLight ? 'text-slate-800' : 'text-slate-200'}>{filteredCount}</strong> personel
          </span>
          <span className="truncate">
            Üst şeritten tek dokunuşla yönetici paneline dönebilirsiniz.
          </span>
        </div>
      </div>
    </div>
  );
};
