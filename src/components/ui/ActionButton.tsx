import React from 'react';

export type ActionButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ActionButtonSize = 'sm' | 'md';

export interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ActionButtonVariant, string> = {
  primary: 'v112-btn-primary',
  secondary: 'v112-btn-secondary',
  ghost: 'rounded-[10px] hover:bg-black/5 dark:hover:bg-white/5 transition-colors',
};

const SIZE_CLASSES: Record<ActionButtonSize, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-xs',
  md: 'min-h-[44px] px-4 py-2.5 text-xs sm:text-sm',
};

/**
 * Accessible action button with 44px default touch target for one-handed
 * mobile shift usage and high-contrast Night/Day styling.
 */
export const ActionButton: React.FC<ActionButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  type = 'button',
  className = '',
  style,
  children,
  ...rest
}) => {
  const ghostStyle: React.CSSProperties | undefined =
    variant === 'ghost' ? { color: 'var(--text-secondary)', ...style } : style;

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`.trim()}
      style={ghostStyle}
      {...rest}
    >
      {children}
    </button>
  );
};
