import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';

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
  onConfirm: (inputValue?: string) => void | Promise<void>;
}

interface AdminConfirmDialogProps {
  dialog: ConfirmDialogState | null;
  isLight: boolean;
  busy?: boolean;
  onClose: () => void;
}

export const AdminConfirmDialog: React.FC<AdminConfirmDialogProps> = ({
  dialog,
  isLight,
  busy = false,
  onClose,
}) => {
  const [inputValue, setInputValue] = useState<string>('');

  useEffect(() => {
    setInputValue('');
  }, [dialog]);

  if (!dialog) return null;

  const variant = dialog.variant || 'warning';

  const iconBgClass =
    variant === 'danger'
      ? isLight
        ? 'bg-rose-100 text-rose-600'
        : 'bg-rose-500/15 text-rose-400'
      : variant === 'primary'
      ? isLight
        ? 'bg-orange-100 text-orange-600'
        : 'bg-orange-500/15 text-orange-400'
      : isLight
      ? 'bg-amber-100 text-amber-600'
      : 'bg-amber-500/15 text-amber-400';

  const confirmBtnClass =
    variant === 'danger'
      ? 'bg-rose-600 hover:bg-rose-500 text-white'
      : variant === 'primary'
      ? 'bg-orange-600 hover:bg-orange-500 text-white'
      : 'bg-amber-500 hover:bg-amber-400 text-slate-950';

  return (
    <div
      data-no-swipe="true"
      onClick={() => {
        if (!busy) onClose();
      }}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="admin-confirm-title"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-[#111827] border-slate-800 text-slate-100'
        }`}
      >
        <div className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBgClass}`}
              >
                {variant === 'danger' ? (
                  <ShieldAlert className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 pt-0.5">
                <h3 id="admin-confirm-title" className="text-sm sm:text-base font-bold leading-snug">
                  {dialog.title}
                </h3>
                <p
                  className={`text-xs leading-relaxed mt-1 ${
                    isLight ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  {dialog.description}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-40 ${
                isLight
                  ? 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                  : 'text-slate-500 hover:bg-slate-800 hover:text-slate-200'
              }`}
              aria-label="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {dialog.details && dialog.details.length > 0 && (
            <div
              className={`rounded-xl border p-3 space-y-1.5 text-xs ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-900/80 border-slate-800 text-slate-300'
              }`}
            >
              {dialog.details.map((line, idx) => (
                <div key={idx} className="leading-snug flex items-start gap-2">
                  <span className="text-orange-500 font-bold shrink-0">•</span>
                  <span>{line}</span>
                </div>
              ))}
            </div>
          )}

          {dialog.inputLabel && (
            <div>
              <label
                className={`block text-[11px] font-bold mb-1 ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                {dialog.inputLabel}
              </label>
              <input
                type="text"
                value={inputValue}
                maxLength={dialog.inputMaxLength || 140}
                disabled={busy}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={dialog.inputPlaceholder || ''}
                className={`w-full px-3 py-2 rounded-xl border text-xs font-medium outline-none transition ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-rose-400'
                    : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-rose-400'
                }`}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className={`h-11 px-4 rounded-xl border text-xs font-semibold transition cursor-pointer disabled:opacity-40 ${
                isLight
                  ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              {dialog.cancelLabel || 'Vazgeç'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void dialog.onConfirm(inputValue.trim() || undefined)}
              className={`h-11 px-4 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-45 ${confirmBtnClass}`}
            >
              {busy ? 'İşleniyor...' : dialog.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
