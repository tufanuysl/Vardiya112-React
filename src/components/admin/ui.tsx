import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, ChevronDown, ChevronRight, Ellipsis, Loader2, Search, X } from 'lucide-react';
import { closeTopBackLayer, useBackLayer } from './backLayers';

/** Yönetici ve personel ekranlarının ortak parçaları. Renkler index.css içindeki .ya kapsamından gelir. */

export const yaScope = (isLight: boolean) => (isLight ? 'ya' : 'ya ya-gece');

const wideQuery = '(min-width: 1024px)';

/** Bilgisayar düzeni (yan yana paneller) mi, telefon düzeni (sayfa sayfa) mi? */
export const useWide = (): boolean => {
  const [wide, setWide] = useState(() => window.matchMedia(wideQuery).matches);
  useEffect(() => {
    const media = window.matchMedia(wideQuery);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
};

type BtnKind = 'outline' | 'solid' | 'green' | 'danger' | 'dangerSolid' | 'ghost';

const btnKinds: Record<BtnKind, string> = {
  outline: 'border border-ya-fieldline bg-ya-card text-ya-ink hover:bg-ya-hover',
  solid: 'border border-ya-pill bg-ya-pill text-ya-pillink hover:opacity-90',
  green: 'border border-ya-greenbtn bg-ya-greenbtn text-white hover:brightness-110',
  danger: 'border border-ya-fieldline bg-ya-card text-ya-red hover:bg-ya-redsoft',
  dangerSolid: 'border border-ya-redbtn bg-ya-redbtn text-white hover:brightness-110',
  ghost: 'border border-transparent text-ya-ink hover:bg-ya-hover',
};

interface BtnProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: BtnKind;
  icon?: React.ReactNode;
  busy?: boolean;
  /** Telefonda sayfanın asıl düğmesi: daha yüksek ve kalın. */
  big?: boolean;
}

export const btnClass = (kind: BtnKind = 'outline', big = false) =>
  `inline-flex items-center justify-center gap-2 text-center leading-tight transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
    big ? 'min-h-[52px] px-4 rounded-[14px] text-base font-bold' : 'min-h-11 px-4 rounded-[13px] text-[15px] font-semibold'
  } ${btnKinds[kind]}`;

export const Btn: React.FC<BtnProps> = ({ kind = 'outline', icon, busy, big, className = '', children, disabled, ...rest }) => (
  <button type="button" {...rest} disabled={disabled || busy} aria-busy={busy || undefined} className={`${btnClass(kind, big)} ${className}`}>
    {busy ? <Loader2 className="w-[18px] h-[18px] shrink-0 motion-safe:animate-spin" aria-hidden="true" /> : icon}
    {children}
  </button>
);

export const IconBtn: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }> = ({
  label,
  className = '',
  children,
  ...rest
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    {...rest}
    className={`w-11 h-11 rounded-xl grid place-items-center shrink-0 text-ya-ink hover:bg-ya-hover transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${className}`}
  >
    {children}
  </button>
);

/** Altı çizili yazı düğmesi: "Hepsini gör" gibi yan yollar. */
export const LinkBtn: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', ...rest }) => (
  <button
    type="button"
    {...rest}
    className={`min-h-11 -my-2 text-sm font-semibold underline underline-offset-4 decoration-1 text-ya-ink hover:opacity-75 cursor-pointer disabled:opacity-50 ${className}`}
  />
);

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = '', ...rest }) => (
  <div {...rest} className={`rounded-[18px] border border-ya-line bg-ya-card overflow-hidden ${className}`} />
);

export const PageTitle: React.FC<{ children: React.ReactNode; actions?: React.ReactNode }> = ({ children, actions }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 min-h-11">
    <h1 className="text-[26px] lg:text-[28px] leading-tight font-bold tracking-[-0.02em] break-words min-w-0">{children}</h1>
    {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
  </div>
);

export const H2: React.FC<{ children: React.ReactNode; right?: React.ReactNode; id?: string }> = ({ children, right, id }) => (
  <div className="flex items-baseline justify-between gap-3">
    <h2 id={id} className="text-base leading-snug font-bold">{children}</h2>
    {right}
  </div>
);

export const Note: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <p className={`text-sm leading-relaxed text-ya-sub max-w-[68ch] ${className}`}>{children}</p>
);

interface RowProps {
  title: React.ReactNode;
  note?: React.ReactNode;
  lead?: React.ReactNode;
  right?: React.ReactNode;
  onClick?: () => void;
  selected?: boolean;
  /** Sağdaki ok; tıklanan satırlarda kendiliğinden çıkar. */
  arrow?: boolean;
  dense?: boolean;
  label?: string;
}

/** Kart içindeki satır. Birden çok satır arka arkaya konduğunda aralarına çizgi girer. */
export const Row: React.FC<RowProps> = ({ title, note, lead, right, onClick, selected, arrow = Boolean(onClick), dense, label }) => {
  const body = (
    <>
      {lead}
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-[15px] font-semibold leading-snug break-words">{title}</span>
        {note && <span className="text-[13px] lg:text-sm leading-snug text-ya-sub break-words">{note}</span>}
      </span>
      {right && <span className="shrink-0 text-sm text-ya-sub">{right}</span>}
      {arrow && <ChevronRight className="w-[18px] h-[18px] shrink-0 text-ya-sub" aria-hidden="true" />}
    </>
  );
  const cls = `w-full px-3.5 lg:px-4 py-2.5 flex items-center gap-3 text-left border-t border-ya-line first:border-t-0 ${
    dense ? 'min-h-[50px]' : 'min-h-[58px]'
  } ${selected ? 'bg-ya-select' : ''}`;
  return onClick ? (
    <button type="button" aria-label={label} onClick={onClick} aria-pressed={selected} className={`${cls} hover:bg-ya-hover transition cursor-pointer`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
};

export const CountTile: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="min-w-9 h-9 px-1.5 rounded-[11px] grid place-items-center bg-ya-redsoft text-ya-red text-[17px] font-extrabold tabular-nums shrink-0">
    {children}
  </span>
);

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className = '',
}: {
  value: T;
  options: Array<{ id: T; label: React.ReactNode }>;
  onChange: (id: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`flex gap-1 p-1 rounded-2xl bg-ya-select ${className}`}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={`flex-1 min-h-11 px-3 rounded-xl text-sm leading-tight cursor-pointer transition ${
              on ? 'bg-ya-card text-ya-ink font-bold shadow-[0_1px_3px_rgba(15,23,42,.18)]' : 'text-ya-sub font-medium hover:text-ya-ink'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export const fieldClass =
  'w-full min-h-12 px-3.5 rounded-[14px] border border-ya-fieldline bg-ya-field text-ya-ink text-base lg:text-[15px] placeholder:text-ya-sub outline-none focus:border-ya-ink focus-visible:outline-2 focus-visible:outline-ya-ink disabled:opacity-60 disabled:cursor-not-allowed';

export const Field: React.FC<{ label: React.ReactNode; hint?: React.ReactNode; className?: string; children: React.ReactNode }> = ({
  label,
  hint,
  className = '',
  children,
}) => (
  <label className={`flex flex-col gap-1.5 min-w-0 ${className}`}>
    <span className="text-[15px] lg:text-sm font-bold leading-snug">{label}</span>
    {children}
    {hint && <span className="text-[13px] leading-snug text-ya-sub">{hint}</span>}
  </label>
);

export const TextInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className = '', ...rest }, ref) => <input ref={ref} autoComplete="off" {...rest} className={`${fieldClass} ${className}`} />
);
TextInput.displayName = 'TextInput';

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({ className = '', children, ...rest }) => (
  <span className="relative block min-w-0">
    <select {...rest} className={`${fieldClass} appearance-none pr-10 truncate cursor-pointer ${className}`}>
      {children}
    </select>
    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-ya-sub pointer-events-none" aria-hidden="true" />
  </span>
);

export const TextArea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({ className = '', ...rest }) => (
  <textarea {...rest} className={`${fieldClass} py-3 leading-relaxed resize-y ${className}`} />
);

export const SearchInput: React.FC<{ value: string; onChange: (value: string) => void; placeholder: string; label: string; className?: string }> = ({
  value,
  onChange,
  placeholder,
  label,
  className = '',
}) => (
  <span className={`relative block ${className}`}>
    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-ya-sub pointer-events-none" aria-hidden="true" />
    <input
      type="search"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`${fieldClass} pl-11 [&::-webkit-search-cancel-button]:hidden ${value ? 'pr-11' : ''}`}
    />
    {value && (
      <button
        type="button"
        aria-label="Aramayı temizle"
        onClick={() => onChange('')}
        className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 grid place-items-center text-ya-sub hover:text-ya-ink cursor-pointer"
      >
        <X className="w-[18px] h-[18px]" aria-hidden="true" />
      </button>
    )}
  </span>
);

export const Switch: React.FC<{ checked: boolean; onChange: () => void; label: string; disabled?: boolean }> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className="w-[60px] h-11 grid place-items-center shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
  >
    <span className={`w-[52px] h-[30px] rounded-full p-[3px] flex transition-colors ${checked ? 'bg-ya-greenbtn justify-end' : 'bg-slate-500 justify-start'}`}>
      <span className="w-6 h-6 rounded-full bg-white" />
    </span>
  </button>
);

export const CheckRow: React.FC<{ checked: boolean; onChange: (checked: boolean) => void; children: React.ReactNode; disabled?: boolean }> = ({
  checked,
  onChange,
  children,
  disabled,
}) => (
  <label className={`min-h-11 py-1.5 flex items-start gap-3 text-[15px] leading-snug ${disabled ? 'opacity-55' : 'cursor-pointer'}`}>
    <input
      type="checkbox"
      className="mt-px w-[22px] h-[22px] shrink-0 accent-ya-greenbtn"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
    <span className="min-w-0">{children}</span>
  </label>
);

export function RadioCards<T extends string>({
  value,
  options,
  onChange,
  label,
  className = 'grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3',
  disabled,
}: {
  value: T | null;
  options: Array<{ id: T; title: React.ReactNode; note?: React.ReactNode }>;
  onChange: (id: T) => void;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={className}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o.id)}
            className={`px-3.5 py-3 rounded-2xl border-2 bg-ya-card text-left flex items-start gap-3 transition cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
              on ? 'border-ya-ink' : 'border-ya-line hover:border-ya-fieldline'
            }`}
          >
            <span
              aria-hidden="true"
              className={`mt-px w-[22px] h-[22px] shrink-0 rounded-full ${on ? 'border-[7px] border-ya-ink' : 'border-2 border-ya-fieldline'}`}
            />
            <span className="min-w-0 flex flex-col gap-0.5">
              <span className="text-[15px] font-bold leading-snug">{o.title}</span>
              {o.note && <span className="text-[13.5px] leading-snug text-ya-sub">{o.note}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export const Notice: React.FC<{ tone?: 'error' | 'ok' | 'plain'; onClose?: () => void; children: React.ReactNode; className?: string }> = ({
  tone = 'plain',
  onClose,
  children,
  className = '',
}) => (
  <div
    role={tone === 'error' ? 'alert' : 'status'}
    className={`min-h-[52px] px-3.5 py-2.5 rounded-[14px] flex items-center gap-2.5 text-[15px] leading-snug ${
      tone === 'error'
        ? 'bg-ya-redsoft text-ya-red font-semibold'
        : tone === 'ok'
        ? 'bg-ya-greensoft text-ya-green font-semibold'
        : 'bg-ya-select text-ya-ink'
    } ${className}`}
  >
    {tone === 'ok' && <Check className="w-5 h-5 shrink-0" aria-hidden="true" />}
    <span className="flex-1 min-w-0 break-words">{children}</span>
    {onClose && (
      <button type="button" aria-label="Kapat" onClick={onClose} className="w-9 h-9 -mr-1 grid place-items-center shrink-0 cursor-pointer hover:opacity-70">
        <X className="w-[18px] h-[18px]" aria-hidden="true" />
      </button>
    )}
  </div>
);

export const Empty: React.FC<{ children: React.ReactNode; action?: React.ReactNode }> = ({ children, action }) => (
  <Card className="px-4 py-6 flex flex-col items-start gap-3 text-[15px] text-ya-sub leading-relaxed">
    <span>{children}</span>
    {action}
  </Card>
);

export interface MenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  icon?: React.ReactNode;
  disabled?: boolean;
}

/** Üç nokta düğmesi ve açılan kısa listesi. */
export const MoreMenu: React.FC<{
  label: string;
  items: Array<MenuItem | null | false | undefined>;
  trigger?: React.ReactNode;
}> = ({ label, items, trigger }) => {
  const [place, setPlace] = useState<{ host: Element; style: React.CSSProperties } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const shown = items.filter(Boolean) as MenuItem[];
  const close = () => setPlace(null);
  useBackLayer(Boolean(place), close);

  // Kartların kenarında kesilmesin diye menü, sayfanın en üst katmanında açılır.
  const open = () => {
    const at = button.current?.getBoundingClientRect();
    const host = button.current?.closest('.ya');
    if (!at || !host) return;
    const height = shown.length * 48 + 14;
    const up = at.bottom + height + 12 > window.innerHeight && at.top > height;
    setPlace({
      host,
      style: {
        ...(up ? { bottom: window.innerHeight - at.top + 6 } : { top: at.bottom + 6 }),
        ...(at.right >= 260 ? { right: Math.max(8, window.innerWidth - at.right) } : { left: Math.max(8, at.left) }),
      },
    });
  };

  useEffect(() => {
    if (!place) return;
    menu.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) close();
    };
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        button.current?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const list = Array.from(menu.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? []);
        const i = list.indexOf(document.activeElement as HTMLElement);
        list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length]?.focus();
      }
    };
    // Dokunuştan önceki kaydırmanın son olayı menüyü kapatmasın; yalnız düğme yer değiştirirse kapanır.
    const at = button.current?.getBoundingClientRect().top;
    const moved = () => {
      if (button.current?.getBoundingClientRect().top !== at) close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keys, true);
    window.addEventListener('scroll', moved, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', keys, true);
      window.removeEventListener('scroll', moved, true);
      window.removeEventListener('resize', close);
    };
  }, [place]);

  if (shown.length === 0) return null;
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={trigger ? undefined : label}
        aria-expanded={Boolean(place)}
        aria-haspopup="menu"
        onClick={() => (place ? close() : open())}
        className={
          trigger
            ? 'min-h-11 px-3 rounded-xl inline-flex items-center gap-2 text-[15px] font-semibold hover:bg-ya-hover transition cursor-pointer whitespace-nowrap shrink-0'
            : 'w-11 h-11 rounded-xl grid place-items-center hover:bg-ya-hover transition cursor-pointer shrink-0'
        }
      >
        {trigger || <Ellipsis className="w-6 h-6" aria-hidden="true" />}
      </button>
      {place &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label={label}
            style={place.style}
            className="fixed z-[80] min-w-[230px] max-w-[min(320px,calc(100vw-16px))] p-1.5 rounded-2xl border border-ya-line bg-ya-card text-ya-ink shadow-[0_12px_32px_rgba(15,23,42,.22)]"
          >
            {shown.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  close();
                  item.onClick();
                }}
                className={`w-full min-h-11 px-3 py-2 rounded-xl flex items-center gap-3 text-left text-[15px] font-semibold leading-snug hover:bg-ya-hover transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  item.danger ? 'text-ya-red' : ''
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>,
          place.host
        )}
    </>
  );
};

/** Telefonda alttan açılan, bilgisayarda ortada duran pencere. */
export const Sheet: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** `page`: bilgisayarda belgeyle düzenleyici yan yana sığacak kadar geniş */
  wide?: boolean | 'page';
  isLight: boolean;
  /** Başlığın altındaki kısa satır */
  note?: React.ReactNode;
  /** Uygulamanın öteki pencerelerinin üstünde açılacaksa katmanı */
  layer?: string;
}> = ({ title, onClose, children, footer, wide, isLight, note, layer = 'z-[60]' }) => {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBackLayer(true, () => closeRef.current());
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const esc = (e: KeyboardEvent) => {
      // Üstte tarayıcının kendi penceresi (vekâlet onayı) açıksa Esc yalnız onu kapatır
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      closeTopBackLayer();
    };
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('keydown', esc);
      before?.focus?.();
    };
  }, []);
  return (
    <div
      data-no-swipe="true"
      onClick={onClose}
      className={`${yaScope(isLight)} fixed inset-0 ${layer} bg-slate-950/60 flex items-end sm:items-center justify-center sm:p-6 animate-fade-in`}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onClick={(e) => e.stopPropagation()}
        className={`w-full min-w-0 ${wide === 'page' ? 'sm:max-w-[1240px]' : wide ? 'sm:max-w-4xl' : 'sm:max-w-lg'} max-h-[92dvh] flex flex-col rounded-t-[22px] sm:rounded-[22px] border border-ya-line bg-ya-bg text-ya-ink shadow-2xl outline-none`}
      >
        <div className={`px-4 pt-3 sm:px-5 flex justify-between gap-3 shrink-0 ${note ? 'items-start pb-2.5' : 'items-center pb-1'}`}>
          <div className={`min-w-0 ${note ? 'pt-2 flex flex-col gap-0.5' : ''}`}>
            <h2 id={id} className="text-lg font-bold leading-snug min-w-0 break-words">{title}</h2>
            {note && <p className="text-sm leading-snug text-ya-sub">{note}</p>}
          </div>
          <IconBtn label="Kapat" onClick={onClose} className="-mr-2">
            <X className="w-[22px] h-[22px]" aria-hidden="true" />
          </IconBtn>
        </div>
        <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 sm:px-5 pt-1 pb-5 flex flex-col gap-4 [&>*]:shrink-0">{children}</div>
        {footer && (
          <div className="shrink-0 px-4 sm:px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+14px)] sm:pb-4 border-t border-ya-line bg-ya-card sm:rounded-b-[22px]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

/** Telefonda bir kişi ya da talep açılınca gelen tam sayfa; alt menüyü örter, geri oku vardır. */
export const SubPage: React.FC<{
  title: React.ReactNode;
  onBack: () => void;
  right?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, onBack, right, footer, children }) => {
  const backRef = useRef(onBack);
  backRef.current = onBack;
  useBackLayer(true, () => backRef.current());
  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-ya-bg text-ya-ink">
      <header className="safe-pt shrink-0">
        <div className="min-h-[56px] pl-1.5 pr-2 flex items-center gap-1">
          <IconBtn label="Geri" onClick={onBack}>
            <ArrowLeft className="w-[22px] h-[22px]" aria-hidden="true" />
          </IconBtn>
          <h1 className="flex-1 min-w-0 text-lg font-bold leading-snug truncate">{title}</h1>
          {right}
        </div>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-1 pb-6 flex flex-col gap-3.5 w-full max-w-3xl mx-auto [&>*]:shrink-0">{children}</div>
      {footer && (
        <footer className="shrink-0 border-t border-ya-line bg-ya-card px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+16px)]">
          <div className="w-full max-w-3xl mx-auto">{footer}</div>
        </footer>
      )}
    </div>
  );
};
