import React from 'react';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  kicker?: string;
  action?: React.ReactNode;
  className?: string;
}

/**
 * Consistent section heading hierarchy (Outfit display title + optional kicker,
 * muted subtitle, and right-aligned action slot).
 */
export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  kicker,
  action,
  className = '',
}) => {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-2 ${className}`.trim()}>
      <div className="min-w-0">
        {kicker && (
          <div
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--brand-112)' }}
          >
            {kicker}
          </div>
        )}
        <h3
          className="text-base font-semibold tracking-tight"
          style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
        >
          {title}
        </h3>
        {subtitle && (
          <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};
