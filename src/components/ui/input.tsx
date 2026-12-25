'use client';

import * as React from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { DateCalendar, validateCalendarInput } from './date-calendar';

const controlBase =
  'flex w-full min-w-0 rounded-none border border-border-strong bg-background text-sm text-foreground placeholder:text-foreground-muted transition-colors duration-150 hover:border-foreground focus-visible:outline-none focus-visible:border-foreground focus-visible:ring-1 focus-visible:ring-foreground aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:opacity-50';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const DateInput = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, onClick, onChange, onKeyDown, ...props }, ref) => {
    const local = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(ref, () => local.current!);
    const [fallback, setFallback] = React.useState(false);
    const [open, setOpen] = React.useState(false);
    const [selected, setSelected] = React.useState('');
    React.useEffect(() => {
      const input = local.current;
      if (!input) return;
      setFallback(input.type !== 'date' || typeof input.showPicker !== 'function');
      validateCalendarInput(input);
    }, [props.value, props.min, props.max]);

    function openPicker() {
      const input = local.current;
      if (!input || input.disabled || input.readOnly) return false;
      if (input.type === 'date' && typeof input.showPicker === 'function') {
        try {
          input.showPicker();
          return true;
        } catch {
          // A platform may expose showPicker without a usable native calendar.
        }
      }
      setFallback(true);
      setSelected(input.value);
      setOpen((previous) => !previous);
      return true;
    }

    function chooseDate(value: string) {
      const input = local.current;
      if (!input) return;
      // Use the native setter so both React's controlled-value tracker and FormData
      // observe exactly the same change as a browser-selected date.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
      validateCalendarInput(input);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      setOpen(false);
      input.focus();
    }

    return (
      <div className="w-full min-w-0">
        <div className="relative w-full">
          <input
            {...props}
            ref={local}
            type="date"
            className={cn(
              controlBase,
              'kaasu-date-input block h-11 w-full max-w-full appearance-none px-3.5 py-2 text-left leading-normal sm:h-10 cursor-pointer',
              fallback && 'pr-11',
              className,
            )}
            inputMode={fallback ? 'none' : props.inputMode}
            onClick={(event) => {
              onClick?.(event);
              if (!event.defaultPrevented && openPicker()) event.preventDefault();
            }}
            onKeyDown={(event) => {
              onKeyDown?.(event);
              if (
                !event.defaultPrevented &&
                event.altKey &&
                event.key === 'ArrowDown' &&
                openPicker()
              )
                event.preventDefault();
            }}
            onChange={(event) => {
              validateCalendarInput(event.currentTarget);
              onChange?.(event);
            }}
          />
          {fallback ? (
            <button
              type="button"
              aria-label="Open date calendar"
              aria-expanded={open}
              disabled={props.disabled || props.readOnly}
              onClick={openPicker}
              className="absolute right-0 top-0 flex h-full w-11 items-center justify-center text-foreground-secondary disabled:opacity-50"
            >
              <CalendarDays aria-hidden="true" size={16} />
            </button>
          ) : (
            <CalendarDays
              aria-hidden="true"
              className="kaasu-date-icon pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-foreground-secondary"
            />
          )}
        </div>
        {open && !props.disabled && !props.readOnly && (
          <DateCalendar
            value={selected}
            min={props.min}
            max={props.max}
            required={props.required}
            onSelect={chooseDate}
            onClose={() => {
              setOpen(false);
              local.current?.focus();
            }}
          />
        )}
      </div>
    );
  },
);
DateInput.displayName = 'DateInput';

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) =>
    type === 'date' ? (
      <DateInput {...props} className={className} ref={ref} />
    ) : (
      <input
        {...props}
        type={type}
        className={cn(controlBase, 'h-11 sm:h-10 px-3.5 py-2', className)}
        ref={ref}
      />
    ),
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

/** A recurring statement/payment day is a day number, not a full calendar date. */
export function DayOfMonthSelect(props: Omit<SelectProps, 'children'>) {
  return (
    <Select {...props}>
      <option value="">Select day</option>
      {Array.from({ length: 31 }, (_, i) => (
        <option value={i + 1} key={i + 1}>
          {i + 1}
        </option>
      ))}
    </Select>
  );
}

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
