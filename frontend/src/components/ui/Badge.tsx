import type { ReactNode } from 'react';

export type BadgeVariant =
  | 'brand'
  | 'accent'
  | 'muted'
  | 'demo'
  | 'success'
  | 'danger'
  | 'warning'
  | 'info';

const STYLES: Record<BadgeVariant, string> = {
  brand:   'bg-brand-light text-brand',
  accent:  'bg-accent-light text-accent-dark',
  muted:   'bg-surface text-muted border border-line',
  demo:    'bg-warning-light text-warning-dark',
  success: 'bg-success-light text-success-dark',
  danger:  'bg-danger-light text-danger-dark',
  warning: 'bg-warning-light text-warning-dark',
  info:    'bg-info-light text-info-dark',
};

export function Badge({
  children,
  variant = 'muted',
}: {
  children: ReactNode;
  variant?: BadgeVariant;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STYLES[variant]}`}
    >
      {children}
    </span>
  );
}
