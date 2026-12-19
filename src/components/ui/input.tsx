import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

const controlBase =
  'flex w-full min-w-0 rounded-none border border-border-strong bg-background text-sm text-foreground placeholder:text-foreground-muted transition-colors duration-150 hover:border-foreground focus-visible:outline-none focus-visible:border-foreground focus-visible:ring-1 focus-visible:ring-foreground aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:opacity-50';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    const isDate = type === 'date';
    return (
      <input
        type={type}
        className={cn(
          controlBase,
          'h-11 sm:h-10 px-3.5 py-2',
          isDate && 'block w-full max-w-full appearance-none text-left leading-normal',
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(controlBase, 'min-h-[84px] px-3.5 py-2.5 leading-relaxed', className)}
        ref={ref}
        {...props}
      />
    );
  },
);
Textarea.displayName = 'Textarea';

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <div className="relative w-full">
        <select
          ref={ref}
          className={cn(
            controlBase,
            'h-11 sm:h-10 appearance-none pl-3.5 pr-10 py-2 cursor-pointer',
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted"
        />
      </div>
    );
  },
);
Select.displayName = 'Select';

export interface FieldLabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  requiredMark?: boolean;
  monoTag?: string;
}

export function FieldLabel({
  className,
  children,
  requiredMark,
  monoTag,
  ...props
}: FieldLabelProps) {
  return (
    <label
      className={cn(
        'flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.14em] leading-tight text-foreground-secondary mb-2',
        className,
      )}
      {...props}
    >
      <span>
        {children}
        {requiredMark && <span className="text-foreground ml-1">*</span>}
      </span>
      {monoTag && (
        <span className="font-mono text-[10px] font-medium text-foreground-muted">{monoTag}</span>
      )}
    </label>
  );
}
