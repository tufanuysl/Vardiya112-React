import React from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { canAdminCreateInstitutionCategory, getInstitutionMeta, resolveSlotPersonnelList, sanitizeUnitCode } from '../../../services/institutionUnitService';
import type { InstitutionUnitDoc } from '../../../types';
import { TURKISH_PROVINCES } from '../../../utils/weather';
import type { AdminConsole } from '../../BureauAdminModal';
import { Btn, Card, Empty, Field, IconBtn, LinkBtn, Note, RadioCards, Row, SearchInput, Segmented, Select, TextInput } from '../ui';
import type { PageProps } from './pages';

const peopleOf = (u: InstitutionUnitDoc) =>
  Array.from({ length: u.numGroups }, (_, g) => resolveSlotPersonnelList(u.groupNames[g], u.groupMembers[g]).length).reduce((a, b) => a + b, 0);

export const orderText = (u: { groupCycleMode?: string; is24HourSystem: boolean; numGroups: number }): string =>
  u.groupCycleMode === 'SECURITY_NWH'
    ? 'Hafta içi gece'
    : u.groupCycleMode === 'TECHNICAL_5_2'
    ? `${u.numGroups} kişi dönüşümlü`
    : `${u.numGroups} grup${u.is24HourSystem ? ', 24 saat' : ''}`;

export const UnitsPage: React.FC<PageProps> = ({ c, wide }) => {
  if (c.unitEditing) return <UnitEditor c={c} />;

  const types = c.allCategoryMetas.filter(
    (m) => canAdminCreateInstitutionCategory(m.id, c.myAdminDoc, c.isSuperAdmin) && c.allUnits.some((u) => u.institutionType === m.id)
  );
  const open = (u: InstitutionUnitDoc) => c.handleRequestSwitchUnit(u.id);
  const edit = (u: InstitutionUnitDoc) => c.handleRequestSwitchUnit(u.id, () => c.navigateToSection('identity'));

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        {c.allUnits.length > 5 && (
          <SearchInput className="flex-1 min-w-[200px] lg:max-w-[320px]" value={c.searchQuery} onChange={c.setSearchQuery} placeholder="İl, birim ya da kod ara" label="Birim ara" />
        )}
        {types.length > 1 && c.allUnits.length > 5 && (
          <div className="w-full sm:w-[220px]">
            <Select aria-label="Birim türü" value={c.filterType} onChange={(e) => c.setFilterType(e.target.value as typeof c.filterType)}>
              <option value="ALL">Bütün türler</option>
              {types.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.shortLabel}
                </option>
              ))}
            </Select>
          </div>
        )}
        {c.canAddUnit && (
          <Btn
            kind="solid"
            className="flex-1 sm:flex-none"
            icon={<Plus className="w-[18px] h-[18px]" aria-hidden="true" />}
            onClick={() => c.handlePrepareNewUnit(c.filterType !== 'ALL' ? c.filterType : undefined)}
          >
            Birim ekle
          </Btn>
        )}
        {c.handleResync && (
          <IconBtn label="Birim listesini yenile" disabled={c.resyncingServer} onClick={() => void c.handleResync!()}>
            <RefreshCw className={`w-5 h-5 ${c.resyncingServer ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
          </IconBtn>
        )}
      </div>

      {c.filteredUnits.length === 0 ? (
        <Empty>{c.allUnits.length === 0 ? 'Henüz birim yok.' : 'Aramana uyan birim yok.'}</Empty>
      ) : wide ? (
        <Card>
          <div aria-hidden="true" className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_80px_auto] gap-3 px-4 py-2.5 text-[13.5px] text-ya-sub">
            <span>Birim</span>
            <span>Düzen</span>
            <span>Kişi</span>
            <span className="w-[136px]" />
          </div>
          {c.filteredUnits.map((u) => {
            const on = c.activeUnit?.id === u.id && !c.isDraftMode;
            return (
              <div key={u.id} className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_80px_auto] gap-3 items-center px-4 py-2 min-h-[62px] border-t border-ya-line text-[15px]">
                <span className="min-w-0">
                  <span className="block font-semibold leading-snug break-words">{u.name}</span>
                  <span className="block text-sm text-ya-sub">{u.city}</span>
                </span>
                <span className="min-w-0">{orderText(u)}</span>
                <span className="tabular-nums">{peopleOf(u)} kişi</span>
                <span className="w-[136px] flex justify-end gap-4">
                  {on ? <span className="text-sm text-ya-sub self-center">Açık</span> : <LinkBtn onClick={() => open(u)}>Aç</LinkBtn>}
                  <LinkBtn onClick={() => edit(u)}>Düzenle</LinkBtn>
                </span>
              </div>
            );
          })}
        </Card>
      ) : (
        <Card>
          {c.filteredUnits.map((u) => (
            <Row
              key={u.id}
              title={u.name}
              note={`${u.city}, ${orderText(u)}, ${peopleOf(u)} kişi`}
              right={c.activeUnit?.id === u.id && !c.isDraftMode ? 'Açık' : undefined}
              onClick={() => edit(u)}
            />
          ))}
        </Card>
      )}
    </>
  );
};

const UnitEditor: React.FC<{ c: AdminConsole }> = ({ c }) => {
  const lists = { acil: c.acilCategoryMetas, destek: c.destekCategoryMetas };
  const tabs = [
    c.acilCategoryMetas.length > 0 && { id: 'acil' as const, label: '112 birimi' },
    c.destekCategoryMetas.length > 0 && { id: 'destek' as const, label: 'Destek' },
    c.canUseCustomCategories && { id: 'custom' as const, label: 'Başka' },
  ].filter((t): t is Exclude<typeof t, false> => Boolean(t));

  return (
    <div className="max-w-[760px] flex flex-col gap-4">
      {!c.isCreatingNewDraft && (
        <LinkBtn className="self-start" onClick={() => c.setUnitEditing(false)}>
          Bütün birimler
        </LinkBtn>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="İl">
          <Select
            value={c.unitCity}
            disabled={!c.canEditShifts}
            onChange={(e) => {
              const city = e.target.value;
              c.setUnitCity(city);
              if (!c.editingUnitId) {
                const meta = getInstitutionMeta(c.unitType);
                c.setUnitName(`${city} ${meta.defaultUnitName}`);
                c.setUnitCode(sanitizeUnitCode(`${city}-${meta.shortLabel}-112`));
              }
            }}
          >
            {TURKISH_PROVINCES.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Birimin adı">
          <TextInput value={c.unitName} disabled={!c.canEditShifts} maxLength={100} onChange={(e) => c.setUnitName(e.target.value)} />
        </Field>
      </div>

      <div className="flex flex-col gap-2.5">
        <span className="text-[15px] lg:text-sm font-bold">Türü</span>
        {tabs.length > 1 && (
          <Segmented label="Tür grubu" className="sm:max-w-[420px]" value={c.identityCategoryTab} options={tabs} onChange={c.setIdentityCategoryTab} />
        )}
        {c.identityCategoryTab !== 'custom' ? (
          <RadioCards
            label="Birimin türü"
            value={c.unitType}
            disabled={!c.canEditShifts}
            options={lists[c.identityCategoryTab].map((m) => ({ id: m.id, title: m.shortLabel }))}
            onChange={c.applySelectedCategory}
          />
        ) : (
          <>
            {c.customCategoriesInUse.length > 0 && (
              <RadioCards
                label="Kullanılan türler"
                value={c.unitType}
                disabled={!c.canEditShifts}
                options={c.customCategoriesInUse.map((name) => ({ id: name, title: name }))}
                onChange={c.applySelectedCategory}
              />
            )}
            <form
              className="flex gap-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                c.handleApplyCustomCategory();
              }}
            >
              <TextInput
                aria-label="Yeni tür adı"
                placeholder="Örneğin bilgi işlem ya da şoför"
                maxLength={40}
                value={c.customCategoryDraft}
                onChange={(e) => c.setCustomCategoryDraft(e.target.value)}
              />
              <Btn type="submit" className="shrink-0" disabled={c.customCategoryDraft.trim().length < 2}>
                Bu türü kullan
              </Btn>
            </form>
          </>
        )}
      </div>

      <Field label="Kurum kodu" hint="Personel birimini bu kodla bulur. Boş bırakma.">
        <span className="flex gap-2.5">
          <TextInput value={c.unitCode} disabled={!c.canEditShifts} maxLength={40} onChange={(e) => c.setUnitCode(sanitizeUnitCode(e.target.value))} />
          <Btn className="shrink-0" disabled={!c.canEditShifts} onClick={c.handleAutoSuggestIdentity}>
            Ad ve kod öner
          </Btn>
        </span>
      </Field>
      {!c.canEditShifts && <Note>Bu birimde yalnız bakabilirsin.</Note>}
    </div>
  );
};
