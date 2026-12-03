import { forwardRef, type SelectHTMLAttributes } from 'react';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ error = false, className = '', children, ...rest }, ref) => (
    <select
      ref={ref}
      className={[
        'w-full rounded-lg border bg-bg px-3 py-2 text-sm text-ink',
        'transition-colors focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-0',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' fill=\'none\' viewBox=\'0 0 20 20\'%3E%3Cpath stroke=\'%236b7280\' stroke-linecap=\'round\' stroke-linejoin=\'round\' stroke-width=\'1.5\' d=\'M6 8l4 4 4-4\'/%3E%3C/svg%3E")] bg-[position:right_0.5rem_center] bg-[size:1.25rem] pr-8',
        error
          ? 'border-danger focus:ring-danger'
          : 'border-line hover:border-brand/40',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </select>
  ),
);

Select.displayName = 'Select';
