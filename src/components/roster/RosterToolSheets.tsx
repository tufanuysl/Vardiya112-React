import React from 'react';
import { CalendarClock, Printer, Share2, SlidersHorizontal, SquareCheckBig } from 'lucide-react';
import { Btn, Card, Field, H2, RadioCards, Row, Segmented, Sheet, Switch, TextInput } from '../admin/ui';
import { DEFAULT_TABLE_PREFS, type RosterMode, type TableThemeMode, type TableVisualPrefs } from './rosterMeta';

const THEMES: Array<{ id: TableThemeMode; title: string; note: string }> = [
  { id: 'classic', title: 'Klasik', note: 'Resmî çizelge gibi' },
  { id: 'modern', title: 'Sade', note: 'İnce, açık çizgiler' },
  { id: 'dark', title: 'Koyu', note: 'Gece gözü yormaz' },
  { id: 'contrast', title: 'Belirgin', note: 'Siyah çizgiler' },
];

type ToggleKey = 'highlightToday' | 'highlightWeekends' | 'showTotalsColumn' | 'showLegend' | 'zebraGroups' | 'boldGroupDividers';

const SAMPLE = [
  ['1', 'Ayşe Er', 'S', '', '', 'A', '', 'S'],
  ['2', 'Can Uz', '', 'A', '', '', 'S', ''],
  ['3', 'Ela Kar', '', '', 'S', '', 'A', ''],
];

/** Seçimlerin tabloda nasıl duracağını gösteren küçük örnek */
const Preview: React.FC<{ prefs: TableVisualPrefs; personBased: boolean }> = ({ prefs, personBased }) => {
  const dark = prefs.tableTheme === 'dark';
  const line = dark ? 'border-slate-700' : prefs.tableTheme === 'contrast' ? 'border-slate-950' : prefs.tableTheme === 'modern' ? 'border-slate-200' : 'border-slate-400';
  const strong = dark ? 'border-b-slate-400' : 'border-b-slate-900';
  const height = prefs.rowDensity === 'compact' ? 'h-6' : prefs.rowDensity === 'comfortable' ? 'h-10' : 'h-8';
  const text = prefs.fontScale === 'sm' ? 'text-xs' : prefs.fontScale === 'lg' ? 'text-base' : 'text-sm';
  const day = (i: number, head = false) =>
    prefs.highlightToday && i === 3
      ? dark
        ? 'bg-[#0c3554]'
        : 'bg-sky-100'
      : prefs.highlightWeekends && i > 4
        ? dark
          ? 'bg-[#21182c]'
          : 'bg-rose-50'
        : head
          ? dark
            ? 'bg-[#11192d]'
            : 'bg-slate-50'
          : '';
  return (
    <div aria-hidden="true" className={`rounded-2xl p-2.5 overflow-hidden border border-ya-line ${dark ? 'bg-[#0b1222] text-slate-100' : 'bg-white text-slate-900'}`}>
      <table className={`w-full table-fixed border-collapse ${text} font-semibold`}>
        <tbody>
          <tr className={height}>
            <td className={`w-7 border ${line} ${day(0, true)}`} />
            <td className={`w-[84px] border ${line} ${day(0, true)}`} />
            {[21, 22, 23, 24, 25, 26].map((d, i) => (
              <td key={d} className={`border text-center tabular-nums ${line} ${day(i, true)}`}>
                {d}
              </td>
            ))}
            {prefs.showTotalsColumn && <td className={`w-9 border text-center ${line} ${day(0, true)}`}>Σ</td>}
          </tr>
          {SAMPLE.map(([no, name, ...codes], r) => (
            <tr key={no} className={`${height} ${prefs.zebraGroups && r % 2 ? (dark ? 'bg-[#121c30]' : 'bg-slate-100') : ''} ${prefs.boldGroupDividers && (personBased || r === 1) ? `border-b-2 ${strong}` : ''}`}>
              <td className={`border-x border-t text-center tabular-nums ${line}`}>{no}</td>
              <td className={`border-x border-t px-1.5 truncate ${line}`}>{name}</td>
              {codes.map((code, i) => (
                <td key={i} className={`border-x border-t text-center ${line} ${day(i)}`}>
                  {code}
                </td>
              ))}
              {prefs.showTotalsColumn && <td className={`border-x border-t text-center tabular-nums ${line}`}>{codes.filter(Boolean).length}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {prefs.showLegend && <p className="pt-1.5 text-xs">S: Sabah, A: Akşam</p>}
    </div>
  );
};

/** Tablonun renkleri, yazı boyutu ve gösterilenler. Seçim hemen uygulanır. */
export const RosterViewSheet: React.FC<{
  isLight: boolean;
  /** Teknik ve güvenlik: grup sözü geçmez */
  personBased: boolean;
  prefs: TableVisualPrefs;
  onChange: <K extends keyof TableVisualPrefs>(key: K, value: TableVisualPrefs[K]) => void;
  onReset: () => void;
  onClose: () => void;
}> = ({ isLight, personBased, prefs, onChange, onReset, onClose }) => {
  const toggles: Array<{ key: ToggleKey; label: string }> = [
    { key: 'highlightToday', label: 'Bugünü renklendir' },
    { key: 'highlightWeekends', label: 'Hafta sonunu renklendir' },
    { key: 'showTotalsColumn', label: 'Toplam nöbet ve saat sütunu' },
    { key: 'showLegend', label: 'Alttaki açıklama satırı' },
    { key: 'zebraGroups', label: personBased ? 'Satırları bir açık, bir koyu yap' : 'Grupları bir açık, bir koyu yap' },
    { key: 'boldGroupDividers', label: personBased ? 'Satır aralarında kalın çizgi' : 'Grupların arasında kalın çizgi' },
  ];
  const untouched = (Object.keys(DEFAULT_TABLE_PREFS) as Array<keyof TableVisualPrefs>).every((k) => prefs[k] === DEFAULT_TABLE_PREFS[k]);
  return (
    <Sheet
      isLight={isLight}
      title="Tablonun görünümü"
      note="Seçtiğin hemen uygulanır. Nöbetler değişmez."
      onClose={onClose}
      footer={
        <div className="flex gap-2.5">
          <Btn className="flex-1" disabled={untouched} onClick={onReset}>
            İlk hâline döndür
          </Btn>
          <Btn kind="solid" className="flex-1" onClick={onClose}>
            Tamam
          </Btn>
        </div>
      }
    >
      <Preview prefs={prefs} personBased={personBased} />
      <RadioCards label="Tablonun renkleri" className="grid gap-2.5 grid-cols-2" value={prefs.tableTheme} options={THEMES} onChange={(id) => onChange('tableTheme', id)} />
      <div className="flex flex-col gap-1.5">
        <H2>Yazı boyutu</H2>
        <Segmented
          label="Yazı boyutu"
          value={prefs.fontScale}
          options={[
            { id: 'sm', label: 'Küçük' },
            { id: 'md', label: 'Orta' },
            { id: 'lg', label: 'Büyük' },
          ]}
          onChange={(id) => onChange('fontScale', id)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <H2>Satır aralığı</H2>
        <Segmented
          label="Satır aralığı"
          value={prefs.rowDensity}
          options={[
            { id: 'compact', label: 'Dar' },
            { id: 'normal', label: 'Orta' },
            { id: 'comfortable', label: 'Geniş' },
          ]}
          onChange={(id) => onChange('rowDensity', id)}
        />
      </div>
      <Card>
        {toggles.map((t) => (
          <div key={t.key} className="min-h-[54px] pl-3.5 pr-2 flex items-center justify-between gap-3 border-t border-ya-line first:border-t-0">
            <span className="text-[15px] font-semibold leading-snug">{t.label}</span>
            <Switch label={t.label} checked={prefs[t.key]} onChange={() => onChange(t.key, !prefs[t.key])} />
          </div>
        ))}
      </Card>
      <Field label="Tablonun başlığı" hint="Boş bırakırsan birimin adı ve ay yazılır.">
        <TextInput maxLength={120} value={prefs.customTitle} onChange={(e) => onChange('customTitle', e.target.value)} />
      </Field>
    </Sheet>
  );
};

const icon = (Icon: typeof Printer) => <Icon className="w-5 h-5 shrink-0 text-ya-sub" aria-hidden="true" />;

/** Personelin çizelgesindeki "Araçlar" penceresi */
export const RosterToolsSheet: React.FC<{
  isLight: boolean;
  /** Grup özeti yalnız gruplarla çalışan birimde vardır */
  showModes: boolean;
  mode: RosterMode;
  onMode: (mode: RosterMode) => void;
  multiSelectOn: boolean;
  onToggleMultiSelect: () => void;
  onOpenView: () => void;
  /** Birime bağlı olmayan kişi nöbet başlangıcını kendi seçer */
  onOpenStart?: () => void;
  onPrint: () => void;
  onShare: () => void;
  onClose: () => void;
}> = (p) => {
  const run = (action: () => void) => () => {
    p.onClose();
    action();
  };
  return (
    <Sheet isLight={p.isLight} title="Çizelge araçları" onClose={p.onClose}>
      {p.showModes && (
        <Segmented
          label="Çizelgede kimler görünsün?"
          value={p.mode}
          options={[
            { id: 'personnel', label: 'Kişiler' },
            { id: 'groups', label: 'Grup özeti' },
          ]}
          onChange={(mode) => run(() => p.onMode(mode))()}
        />
      )}
      <Card>
        <Row lead={icon(Printer)} title="Yazdır ya da PDF yap" onClick={run(p.onPrint)} />
        <Row lead={icon(Share2)} title="Görsel olarak paylaş" onClick={run(p.onShare)} />
        <Row lead={icon(SquareCheckBig)} title={p.multiSelectOn ? 'Toplu seçimi kapat' : 'Birden çok gün seç'} onClick={run(p.onToggleMultiSelect)} />
        <Row lead={icon(SlidersHorizontal)} title="Tablonun görünümü" onClick={run(p.onOpenView)} />
        {p.onOpenStart && <Row lead={icon(CalendarClock)} title="Nöbet başlangıcı" onClick={run(p.onOpenStart)} />}
      </Card>
    </Sheet>
  );
};
