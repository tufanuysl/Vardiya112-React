import React, { useId, useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';

/** Güncelleme Merkezi'nin ortak parçaları. */

export const mutedClass = (isLight: boolean) => (isLight ? 'text-slate-600' : 'text-slate-400');

export const fieldClass = (isLight: boolean) =>
  `w-full min-h-[44px] px-3 rounded-xl border text-sm outline-none transition-colors disabled:opacity-60 ${
    isLight
      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-500 focus:border-rose-600'
      : 'bg-slate-950/50 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-rose-500'
  }`;

export const UpdateButton: React.FC<{
  isLight: boolean;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  primary?: boolean;
  icon?: React.ReactNode;
  title?: string;
  children: React.ReactNode;
}> = ({ isLight, onClick, disabled, busy, primary, icon, title, children }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    disabled={disabled || busy}
    className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
      primary
        ? 'bg-rose-700 hover:bg-rose-800 text-white'
        : isLight
        ? 'bg-white hover:bg-slate-50 border border-slate-300 text-slate-800'
        : 'bg-slate-800/70 hover:bg-slate-800 border border-slate-700 text-slate-100'
    }`}
  >
    {busy ? <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" /> : icon}
    <span>{children}</span>
  </button>
);

/** Başlıklı bölüm. Açıklama, bu bölümün ne zaman kullanılacağını söyler. */
export const UpdateSection: React.FC<{
  isLight: boolean;
  title: string;
  text: React.ReactNode;
  children: React.ReactNode;
}> = ({ isLight, title, text, children }) => {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={`rounded-2xl border ${
        isLight ? 'bg-white border-slate-200' : 'bg-slate-900/55 border-slate-800'
      }`}
    >
      <div className="p-4 sm:p-5">
        <h3 id={id} className="text-base font-bold leading-snug">
          {title}
        </h3>
        <p className={`text-[13px] leading-relaxed mt-1 max-w-[75ch] ${mutedClass(isLight)}`}>{text}</p>
      </div>
      <div className={`border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>{children}</div>
    </section>
  );
};

/** Sırayla yapılan iş: numara, ne olduğu, sağda ya da altta denetimi. */
export const UpdateStep: React.FC<{
  isLight: boolean;
  no: number;
  title: string;
  text: React.ReactNode;
  children?: React.ReactNode;
}> = ({ isLight, no, title, text, children }) => (
  <li className={`p-4 sm:px-5 flex gap-3 border-b last:border-b-0 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
    <span
      aria-hidden="true"
      className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
        isLight ? 'bg-slate-200 text-slate-800' : 'bg-slate-700 text-slate-100'
      }`}
    >
      {no}
    </span>
    <div className="flex-1 min-w-0">
      <h4 className="text-sm font-bold leading-6">{title}</h4>
      <p className={`text-[13px] leading-relaxed ${mutedClass(isLight)}`}>{text}</p>
      {children && <div className="mt-3 space-y-3">{children}</div>}
    </div>
  </li>
);

export const UpdateCheckbox: React.FC<{
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  text: string;
}> = ({ checked, disabled, onChange, title, text }) => (
  <label className="flex items-start gap-3 min-h-[44px] py-1.5 text-[13px] leading-relaxed cursor-pointer">
    <input
      type="checkbox"
      className="mt-0.5 h-5 w-5 shrink-0 accent-rose-700"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
    <span>
      <strong>{title}</strong> {text}
    </span>
  </label>
);

export const UpdateProgress: React.FC<{ isLight: boolean; label: string; percent: number }> = ({
  isLight,
  label,
  percent,
}) => (
  <div role="status" className="space-y-2">
    <div className="flex items-center justify-between gap-3 text-[13px] font-semibold">
      <span className="min-w-0">{label}</span>
      <span className="tabular-nums shrink-0">%{Math.min(100, Math.round(percent))}</span>
    </div>
    <div className={`h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
      <div
        className="h-full bg-emerald-600 transition-[width] duration-200"
        style={{ width: `${Math.max(4, Math.min(100, percent))}%` }}
      />
    </div>
  </div>
);

/** Nadiren gereken araçlar için kapalı duran bölüm. İçerik ilk açılışta yüklenir. */
export const UpdateFold: React.FC<{
  isLight: boolean;
  title: string;
  hint: string;
  children: React.ReactNode;
}> = ({ isLight, title, hint, children }) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className={`w-full min-h-[56px] px-4 sm:px-5 py-2.5 flex items-center gap-3 text-left cursor-pointer transition-colors ${
          isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
        }`}
      >
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold">{title}</span>
          <span className={`block text-xs leading-snug mt-0.5 ${mutedClass(isLight)}`}>{hint}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 shrink-0 transition-transform ${mutedClass(isLight)} ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div id={id} className="px-4 sm:px-5 pb-5 pt-1 space-y-4">
          {children}
        </div>
      )}
    </div>
  );
};
