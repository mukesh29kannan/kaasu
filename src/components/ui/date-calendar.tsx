'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MIN = '0001-01-01',
  MAX = '9999-12-31';
const iso = (year: number, month: number, day: number) =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const date = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < MIN || value > MAX) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value ? d : null;
};
const parts = (value: string) => ({
  year: Number(value.slice(0, 4)),
  month: Number(value.slice(5, 7)),
});
const days = (year: number, month: number) =>
  month === 2
    ? year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
      ? 29
      : 28
    : [4, 6, 9, 11].includes(month)
      ? 30
      : 31;
const bound = (value: string, min: string, max: string) =>
  value < min ? min : value > max ? max : value;

/** Validate the text fallback on browsers that do not implement input[type=date]. */
export function validateCalendarInput(input: HTMLInputElement) {
  if (input.type === 'date' || !input.value) {
    input.setCustomValidity('');
    return;
  }
  const value = input.value;
  const min = input.getAttribute('min') || MIN;
  const max = input.getAttribute('max') || MAX;
  input.setCustomValidity(
    !date(value)
      ? 'Choose a valid calendar date.'
      : value < min || value > max
        ? `Choose a date from ${min} to ${max}.`
        : '',
  );
}

export function DateCalendar({
  value,
  min: minimum,
  max: maximum,
  required,
  onSelect,
  onClose,
}: {
  value: string;
  min?: string | number;
  max?: string | number;
  required?: boolean;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const min = date(String(minimum ?? '')) ? String(minimum) : MIN;
  const max = date(String(maximum ?? '')) ? String(maximum) : MAX;
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const [month, setMonth] = React.useState(() =>
    parts(bound(date(value) ? value : today, min, max)),
  );
  const { year, month: m } = month;
  const minYear = parts(min).year,
    maxYear = parts(max).year;
  const monthIndex = (year - 1) * 12 + m - 1;
  function allowed(day: string) {
    return day >= min && day <= max;
  }
  function monthAllowed(y: number, mo: number) {
    return iso(y, mo, 1) <= max && iso(y, mo, days(y, mo)) >= min;
  }
  function monthAt(index: number) {
    return { year: Math.floor(index / 12) + 1, month: (index % 12) + 1 };
  }
  function chooseMonth(y: number, mo: number) {
    setMonth(parts(bound(iso(y, mo, 1), min, max)));
  }
  const previous = monthAt(monthIndex - 1),
    next = monthAt(monthIndex + 1);
  const offset = date(iso(year, m, 1))!.getUTCDay();
  const total = days(year, m);
  const yearStart = Math.max(minYear, year - 50),
    yearEnd = Math.min(maxYear, year + 50);
  const navStyle =
    'flex size-10 shrink-0 items-center justify-center border border-border text-foreground hover:border-foreground disabled:opacity-35';
  return (
    <div
      role="group"
      aria-label="Date calendar"
      className="mt-2 space-y-2 border border-border-strong bg-surface p-2"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Previous month"
          className={navStyle}
          disabled={monthIndex <= 0 || !monthAllowed(previous.year, previous.month)}
          onClick={() => setMonth(previous)}
        >
          <ChevronLeft size={18} />
        </button>
        <select
          aria-label="Calendar month"
          className="min-w-0 flex-1 border border-border bg-background px-1 py-2 text-sm"
          value={m}
          onChange={(event) => chooseMonth(year, Number(event.target.value))}
        >
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1} disabled={!monthAllowed(year, i + 1)}>
              {name.slice(0, 3)}
            </option>
          ))}
        </select>
        <select
          aria-label="Calendar year"
          className="min-w-0 flex-1 border border-border bg-background px-1 py-2 text-sm"
          value={year}
          onChange={(event) => chooseMonth(Number(event.target.value), m)}
        >
          {Array.from({ length: Math.max(0, yearEnd - yearStart + 1) }, (_, i) => (
            <option key={yearStart + i} value={yearStart + i}>
              {yearStart + i}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Next month"
          className={navStyle}
          disabled={monthIndex >= 9999 * 12 - 1 || !monthAllowed(next.year, next.month)}
          onClick={() => setMonth(next)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((name) => (
          <span key={name} className="py-1 text-[11px] text-foreground-secondary">
            {name}
          </span>
        ))}
        {Array.from({ length: Math.ceil((offset + total) / 7) * 7 }, (_, i) => {
          const day = i - offset + 1;
          if (day < 1 || day > total) return <span key={`empty-${i}`} />;
          const selected = iso(year, m, day),
            active = selected === value;
          return (
            <button
              key={selected}
              type="button"
              aria-label={`${day} ${MONTHS[m - 1]} ${year}`}
              aria-pressed={active}
              disabled={!allowed(selected)}
              onClick={() => onSelect(selected)}
              className={cn(
                'min-h-10 border border-transparent text-sm tabular-nums hover:border-foreground disabled:opacity-35',
                selected === today && 'border-border-strong',
                active && 'bg-foreground text-background',
              )}
            >
              {day}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between border-t border-divider pt-1 text-sm font-semibold">
        <button
          type="button"
          className="min-h-10 px-2 disabled:opacity-35"
          disabled={!allowed(today)}
          onClick={() => onSelect(today)}
        >
          Today
        </button>
        {!required && value && (
          <button type="button" className="min-h-10 px-2" onClick={() => onSelect('')}>
            Clear
          </button>
        )}
        <button type="button" className="min-h-10 px-2" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
