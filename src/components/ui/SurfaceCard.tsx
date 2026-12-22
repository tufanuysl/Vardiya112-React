import React from 'react';

export type SurfaceCardVariant = 'surface' | 'elevated' | 'accent';
export type SurfaceCardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface SurfaceCardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'article';
  variant?: SurfaceCardVariant;
  padding?: SurfaceCardPadding;
}

const PADDING_MAP: Record<SurfaceCardPadding, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-4 sm:p-5',
};

/**
 * Primary surface container for Vardiya 112 Design System v1.
 * Keeps elevation crisp via 1px semantic borders and subtle surface contrast
 * instead of heavy shadows or multi-nested rounded cards.
 */
export const SurfaceCard: React.FC<SurfaceCardProps> = ({
  as = 'section',
  variant = 'surface',
  padding = 'md',
  className = '',
  style,
  children,
  ...rest
}) => {
  const Tag = as;
  const variantClass = variant === 'elevated' ? 'v112-sub' : 'v112-card';
  const accentStyle: React.CSSProperties | undefined =
    variant === 'accent'
      ? {
          borderColor: 'var(--summary-border)',
          background: 'var(--summary-bg)',
          ...style,
        }
      : style;

  return (
    <Tag
      className={`${variantClass} ${PADDING_MAP[padding]} ${className}`.trim()}
      style={accentStyle}
      {...rest}
    >
      {children}
    </Tag>
  );
};
