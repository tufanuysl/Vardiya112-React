import React from 'react';
import { ChevronRight } from 'lucide-react';

/** Ayarlar sayfasının ortak parçaları: başlıklı grup, satır, anahtar ve seçenek çubuğu. */

export const SettingsGroup: React.FC<{
  title?: string;
  isLight: boolean;
  children: React.ReactNode;
}> = ({ title, isLight, children }) => (
  <section>
    {title && (
      <h3
        className={`px-1 mb-2 text-[13px] font-bold ${isLight ? 'text-slate-600' : 'text-slate-300'}`}
      >
        {title}
      </h3>
    )}
    <div
      className={`rounded-2xl border overflow-hidden divide-y ${
        isLight
          ? 'bg-white border-slate-200 divide-slate-200/80'
          : 'bg-slate-900/55 border-slate-800 divide-slate-800/80'
      }`}
    >
      {children}
    </div>
  </section>
);

interface SettingsRowProps {
  isLight: boolean;
  icon?: React.ReactNode;
  label: string;
  hint?: React.ReactNode;
  /** Sağda görünen güncel değer. */
  value?: React.ReactNode;
  /** Dikkat isteyen değer: kırmızı görünür. */
  alert?: boolean;
  /** Verilirse satırın tamamı düğmedir. */
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger' | 'admin';
  /** Satır başka sayfa açmaz, işi hemen yapar: ok işareti çizilmez. */
  isAction?: boolean;
  /** Sağdaki denetim (anahtar, seçim kutusu). onClick ile birlikte kullanılmaz. */
  children?: React.ReactNode;
}

export const SettingsRow: React.FC<SettingsRowProps> = ({
  isLight,
  icon,
  label,
  hint,
  value,
  alert,
  onClick,
  disabled,
  tone = 'default',
  isAction = false,
  children,
}) => {
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';
  const toneText =
    tone === 'danger'
      ? isLight
        ? 'text-rose-700'
        : 'text-rose-300'
      : tone === 'admin'
      ? isLight
        ? 'text-orange-700'
        : 'text-orange-300'
      : '';
  const body = (
    <>
      {icon && (
        <span className={`w-5 h-5 flex items-center justify-center shrink-0 ${toneText || muted}`}>
          {icon}
        </span>
      )}
      <span className="flex-1 min-w-0">
        <span className={`block text-sm font-semibold leading-snug ${toneText}`}>{label}</span>
        {hint && <span className={`block text-xs leading-snug mt-0.5 ${muted}`}>{hint}</span>}
      </span>
      {value !== undefined && value !== null && (
        <span
          className={`text-[13px] font-medium text-right shrink-0 max-w-[46%] truncate ${
            alert ? (isLight ? 'text-rose-700' : 'text-rose-300') : muted
          }`}
        >
          {value}
        </span>
      )}
      {children}
      {onClick && tone === 'default' && !isAction && (
        <ChevronRight className={`w-4 h-4 shrink-0 -mr-1 ${muted}`} aria-hidden="true" />
      )}
    </>
  );
  const base = 'w-full min-h-[54px] px-4 py-2.5 flex items-center gap-3 text-left';
  if (!onClick) return <div className={base}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${base} transition-colors cursor-pointer disabled:opacity-60 ${
        isLight ? 'hover:bg-slate-50 active:bg-slate-100' : 'hover:bg-slate-800/50 active:bg-slate-800'
      }`}
    >
      {body}
    </button>
  );
};

export const SettingsSwitch: React.FC<{
  isLight: boolean;
  checked: boolean;
  label: string;
  onToggle: () => void;
}> = ({ isLight, checked, label, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onToggle}
    className="min-h-[44px] min-w-[52px] flex items-center justify-end shrink-0 cursor-pointer"
  >
    <span
      className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
        checked ? 'bg-emerald-600' : isLight ? 'bg-slate-300' : 'bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </span>
  </button>
);

export function SettingsSegment<T extends string | number>({
  isLight,
  label,
  options,
  value,
  onChange,
}: {
  isLight: boolean;
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`flex p-1 rounded-xl ${isLight ? 'bg-slate-100' : 'bg-slate-950/60'}`}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(opt.value)}
            className={`flex-1 h-9 px-3 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              selected
                ? isLight
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'bg-slate-700 text-white'
                : isLight
                ? 'text-slate-600'
                : 'text-slate-400'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** Dikkat isteyen durum: ne olduğu, ne yapılacağı ve tek düğme. */
export const SettingsNotice: React.FC<{
  isLight: boolean;
  title: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ isLight, title, text, actionLabel, onAction }) => (
  <div
    role="status"
    className={`rounded-2xl border p-4 ${
      isLight
        ? 'bg-amber-50 border-amber-300 text-amber-950'
        : 'bg-amber-500/10 border-amber-500/35 text-amber-50'
    }`}
  >
    <div className="text-sm font-bold">{title}</div>
    <p className="text-[13px] leading-snug mt-1 opacity-90">{text}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className={`mt-3 min-h-[44px] px-4 rounded-xl text-[13px] font-bold cursor-pointer ${
          isLight ? 'bg-amber-900 text-white' : 'bg-amber-300 text-amber-950'
        }`}
      >
        {actionLabel}
      </button>
    )}
  </div>
);
