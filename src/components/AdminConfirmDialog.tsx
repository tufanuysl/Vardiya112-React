import React, { useEffect, useId, useRef, useState } from 'react';
import { useBackLayer } from './admin/backLayers';
import { Btn, Field, TextInput, yaScope } from './admin/ui';

export interface ConfirmDialogState {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  inputLabel?: string;
  inputPlaceholder?: string;
  inputMaxLength?: number;
  /** İşlemle birlikte seçilebilen ek adım; kapalı başlar. */
  checkLabel?: string;
  checkHint?: string;
  onConfirm: (inputValue?: string, checked?: boolean) => void | Promise<void>;
}

interface AdminConfirmDialogProps {
  dialog: ConfirmDialogState | null;
  isLight: boolean;
  busy?: boolean;
  onClose: () => void;
}

export const AdminConfirmDialog: React.FC<AdminConfirmDialogProps> = ({ dialog, isLight, busy = false, onClose }) => {
  const [inputValue, setInputValue] = useState('');
  const [checked, setChecked] = useState(false);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = () => {
    if (!busy) onClose();
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useBackLayer(Boolean(dialog), () => closeRef.current());

  useEffect(() => {
    if (!dialog) return;
    setInputValue('');
    setChecked(false);
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      closeRef.current();
    };
    window.addEventListener('keydown', esc, true);
    return () => {
      window.removeEventListener('keydown', esc, true);
      before?.focus?.();
    };
  }, [dialog]);

  if (!dialog) return null;
  return (
    <div
      data-no-swipe="true"
      onClick={close}
      className={`${yaScope(isLight)} fixed inset-0 z-[70] bg-slate-950/60 flex items-center justify-center p-4 animate-fade-in`}
    >
      <div
        ref={box}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-d`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-[22px] border border-ya-line bg-ya-card text-ya-ink shadow-2xl outline-none p-5 flex flex-col gap-3"
      >
        <h2 id={`${id}-t`} className="text-lg font-bold leading-snug break-words">
          {dialog.title}
        </h2>
        <p id={`${id}-d`} className="text-[15px] leading-relaxed break-words">
          {dialog.description}
        </p>
        {dialog.details && dialog.details.length > 0 && (
          <ul className="list-disc pl-5 flex flex-col gap-1.5 text-[15px] leading-snug marker:text-ya-sub">
            {dialog.details.map((line, i) => (
              <li key={i} className="break-words">
                {line}
              </li>
            ))}
          </ul>
        )}
        {dialog.inputLabel && (
          <Field label={dialog.inputLabel}>
            <TextInput
              value={inputValue}
              maxLength={dialog.inputMaxLength || 140}
              disabled={busy}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={dialog.inputPlaceholder || ''}
            />
          </Field>
        )}
        {dialog.checkLabel && (
          <label className="min-h-11 py-2 flex items-start gap-3 text-[15px] leading-snug cursor-pointer">
            <input
              type="checkbox"
              className="w-[22px] h-[22px] shrink-0 accent-ya-redbtn"
              checked={checked}
              disabled={busy}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-semibold">{dialog.checkLabel}</span>
              {dialog.checkHint && <span className="text-sm text-ya-sub">{dialog.checkHint}</span>}
            </span>
          </label>
        )}
        <div className="flex gap-2.5 pt-1.5">
          <Btn className="flex-1" disabled={busy} onClick={close}>
            {dialog.cancelLabel || 'Vazgeç'}
          </Btn>
          <Btn kind={dialog.variant === 'danger' ? 'dangerSolid' : 'solid'} className="flex-1" busy={busy} onClick={() => void dialog.onConfirm(inputValue.trim() || undefined, checked)}>
            {dialog.confirmLabel}
          </Btn>
        </div>
      </div>
    </div>
  );
};
