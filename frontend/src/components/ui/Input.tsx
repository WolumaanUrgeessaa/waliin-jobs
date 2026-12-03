import { forwardRef, type InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ error = false, className = '', ...rest }, ref) => (
    <input
      ref={ref}
      className={[
        'w-full rounded-lg border bg-bg px-3 py-2 text-sm text-ink placeholder:text-subtle',
        'transition-colors focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-0',
        'disabled:cursor-not-allowed disabled:opacity-50',
        error
          ? 'border-danger focus:ring-danger'
          : 'border-line hover:border-brand/40',
        className,
      ].join(' ')}
      {...rest}
    />
  ),
);

Input.displayName = 'Input';
