import { forwardRef, type TextareaHTMLAttributes } from 'react';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ error = false, className = '', ...rest }, ref) => (
    <textarea
      ref={ref}
      className={[
        'w-full rounded-lg border bg-bg px-3 py-2 text-sm text-ink placeholder:text-subtle',
        'transition-colors focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-0',
        'disabled:cursor-not-allowed disabled:opacity-50 resize-y min-h-[80px]',
        error
          ? 'border-danger focus:ring-danger'
          : 'border-line hover:border-brand/40',
        className,
      ].join(' ')}
      {...rest}
    />
  ),
);

Textarea.displayName = 'Textarea';
