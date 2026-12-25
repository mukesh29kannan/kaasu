/** Calendar-only arithmetic. Never interpret a selected day in the device timezone. */
export const MONTHS = [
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
] as const;
export const EARLIEST_DATE = '0001-01-01';
export const LATEST_DATE = '9999-12-31';

export type CalendarMonth = { year: number; month: number }; // month is 1-based

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function calendarDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseCalendarDate(
  value: string,
): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function formatCalendarDate(value: string): string {
  const date = parseCalendarDate(value);
  if (!date) return '';
  return `${String(date.day).padStart(2, '0')} ${MONTHS[date.month - 1]!.slice(0, 3)} ${String(date.year).padStart(4, '0')}`;
}

export function shiftCalendarMonth({ year, month }: CalendarMonth, offset: number): CalendarMonth {
  const index = Math.max(0, Math.min(9999 * 12 - 1, (year - 1) * 12 + month - 1 + offset));
  return { year: Math.floor(index / 12) + 1, month: (index % 12) + 1 };
}

export function dateAllowed(value: string, min = EARLIEST_DATE, max = LATEST_DATE): boolean {
  return !!parseCalendarDate(value) && value >= min && value <= max;
}

export function monthAllowed({ year, month }: CalendarMonth, min: string, max: string): boolean {
  return (
    calendarDate(year, month, 1) <= max &&
    calendarDate(year, month, daysInMonth(year, month)) >= min
  );
}

export function clampDate(value: string, min: string, max: string): string {
  return value < min ? min : value > max ? max : value;
}

/** Sunday-first, complete weeks, with empty cells outside the displayed month. */
export function calendarWeeks(year: number, month: number): (string | null)[][] {
  const first = new Date(0);
  first.setUTCFullYear(year, month - 1, 1);
  first.setUTCHours(0, 0, 0, 0);
  const offset = first.getUTCDay();
  const total = daysInMonth(year, month);
  const cells: (string | null)[] = Array.from(
    { length: Math.ceil((offset + total) / 7) * 7 },
    (_, i) => {
      const day = i - offset + 1;
      return day < 1 || day > total ? null : calendarDate(year, month, day);
    },
  );
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
