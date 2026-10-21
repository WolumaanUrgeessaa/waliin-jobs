import type { ReactNode } from 'react';

const STYLES: Record<string, string> = {
  brand: 'bg-brand-light text-brand',
  accent: 'bg-accent-light text-accent-dark',
  muted: 'bg-surface text-muted border border-line',
  demo: 'bg-amber-100 text-amber-800',
};

export function Badge({
  children,
  variant = 'muted',
}: {
  children: ReactNode;
  variant?: keyof typeof STYLES;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STYLES[variant]}`}
    >
      {children}
    </span>
  );
}
