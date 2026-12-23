import { TZDate } from '@date-fns/tz';
import { format, startOfMonth, endOfMonth, startOfDay, endOfDay, subMonths } from 'date-fns';

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns a TZDate anchored in the given IANA timezone (defaults to Asia/Kolkata).
 */
export function toZonedDate(date: Date | string | number, timeZone = DEFAULT_TIMEZONE): TZDate {
  return new TZDate(new Date(date).getTime(), timeZone);
}

/**
 * Returns the UTC Date bounds [start, end] for a calendar month (year, 1-based month)
 * in the specified timezone (default Asia/Kolkata).
 */
export function getMonthBoundsInTz(
  year: number,
  month1Based: number,
  timeZone = DEFAULT_TIMEZONE,
): { start: Date; end: Date } {
  const zonedRef = new TZDate(year, month1Based - 1, 1, 12, 0, 0, timeZone);
  const start = new Date(startOfMonth(zonedRef).getTime());
  const end = new Date(endOfMonth(zonedRef).getTime());
  return { start, end };
}

/**
 * Returns the UTC Date bounds for the current month in Asia/Kolkata.
 */
export function getCurrentMonthBounds(
  now: Date = new Date(),
  timeZone = DEFAULT_TIMEZONE,
): { start: Date; end: Date; year: number; month: number } {
  const zoned = toZonedDate(now, timeZone);
  const year = zoned.getFullYear();
  const month = zoned.getMonth() + 1;
  const { start, end } = getMonthBoundsInTz(year, month, timeZone);
  return { start, end, year, month };
}

/**
 * Returns UTC Date bounds for a single calendar day in Asia/Kolkata.
 */
export function getDayBoundsInTz(
  date: Date | string,
  timeZone = DEFAULT_TIMEZONE,
): { start: Date; end: Date } {
  const zoned = toZonedDate(date, timeZone);
  return {
    start: new Date(startOfDay(zoned).getTime()),
    end: new Date(endOfDay(zoned).getTime()),
  };
}

/**
 * Parses a YYYY-MM-DD date string at noon in Asia/Kolkata (UTC Date).
 */
export function parseDateInputIST(dateStr: string, timeZone = DEFAULT_TIMEZONE): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Invalid date string: ${dateStr}`);
    }
    return parsed;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const zoned = new TZDate(year, month - 1, day, 12, 0, 0, timeZone);
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    zoned.getFullYear() !== year ||
    zoned.getMonth() !== month - 1 ||
    zoned.getDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${dateStr}`);
  }
  return new Date(zoned.getTime());
}

/**
 * Formats a Date into YYYY-MM-DD in Asia/Kolkata.
 */
export function toISODateIST(date: Date | string, timeZone = DEFAULT_TIMEZONE): string {
  return format(toZonedDate(date, timeZone), 'yyyy-MM-dd');
}

/**
 * Formats a Date into YYYY-MM in Asia/Kolkata.
 */
export function toYearMonthIST(date: Date | string, timeZone = DEFAULT_TIMEZONE): string {
  return format(toZonedDate(date, timeZone), 'yyyy-MM');
}

/**
 * Human-readable Indian date formatting (e.g. "17 Dec 2026").
 */
export function formatDateIN(date: Date | string, timeZone = DEFAULT_TIMEZONE): string {
  return format(toZonedDate(date, timeZone), 'dd MMM yyyy');
}

/**
 * Human-readable date + time formatting in Asia/Kolkata.
 */
export function formatDateTimeIN(date: Date | string, timeZone = DEFAULT_TIMEZONE): string {
  return format(toZonedDate(date, timeZone), 'dd MMM yyyy, hh:mm a');
}

/**
 * Returns the last N months keys (YYYY-MM) in ascending order for Asia/Kolkata.
 */
export function getRecentMonthKeys(
  count: number,
  now: Date = new Date(),
  timeZone = DEFAULT_TIMEZONE,
): Array<{ key: string; label: string; year: number; month: number }> {
  const zonedNow = toZonedDate(now, timeZone);
  const result: Array<{ key: string; label: string; year: number; month: number }> = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = subMonths(zonedNow, i);
    result.push({
      key: format(d, 'yyyy-MM'),
      label: format(d, 'MMM yy'),
      year: d.getFullYear(),
      month: d.getMonth() + 1,
    });
  }
  return result;
}

/** Exact calendar-month buckets for an inclusive date range, capped for bounded reports. */
export function getRangeMonthKeys(start: Date, end: Date, timeZone = DEFAULT_TIMEZONE) {
  const first = toZonedDate(start, timeZone);
  const last = toZonedDate(end, timeZone);
  const count =
    (last.getFullYear() - first.getFullYear()) * 12 + last.getMonth() - first.getMonth() + 1;
  if (start > end || count < 1 || count > 24) {
    throw new Error('Choose a date range covering no more than 24 calendar months.');
  }
  return getRecentMonthKeys(count, end, timeZone);
}
