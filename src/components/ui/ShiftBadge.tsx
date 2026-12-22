import React from 'react';

export type ShiftBadgeTone = 'shift24' | 'day' | 'night' | 'leave' | 'rest' | 'brand';

export interface ShiftBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone: ShiftBadgeTone;
  size?: 'xs' | 'sm';
  dot?: boolean;
}

const TONE_TOKENS: Record<ShiftBadgeTone, { color: string; bg: string }> = {
  shift24: { color: 'var(--shift-24)', bg: 'var(--shift-24-soft)' },
  day: { color: 'var(--shift-day)', bg: 'var(--shift-day-soft)' },
  night: { color: 'var(--shift-night)', bg: 'var(--shift-night-soft)' },
  leave: { color: 'var(--shift-leave)', bg: 'var(--shift-leave-soft)' },
  rest: { color: 'var(--shift-rest)', bg: 'var(--shift-rest-soft)' },
  brand: { color: 'var(--brand-112)', bg: 'var(--brand-112-soft)' },
};

/**
 * Unified semantic shift & status badge used consistently across HomeTab,
 * CalendarTab, ShiftRosterTableModal, StatsTab, and Admin panels.
 */
export const ShiftBadge: React.FC<ShiftBadgeProps> = ({
  tone,
  size = 'sm',
  dot = false,
  className = '',
  style,
  children,
  ...rest
}) => {
  const tokens = TONE_TOKENS[tone];
  const sizeClass = size === 'xs' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold leading-none whitespace-nowrap ${sizeClass} ${className}`.trim()}
      style={{
        backgroundColor: tokens.bg,
        color: tokens.color,
        ...style,
      }}
      {...rest}
    >
      {dot && (
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: tokens.color }}
        />
      )}
      {children}
    </span>
  );
};
