import { describe, expect, it } from 'vitest';
import {
  calendarDate,
  calendarWeeks,
  clampDate,
  dateAllowed,
  daysInMonth,
  formatCalendarDate,
  monthAllowed,
  parseCalendarDate,
  shiftCalendarMonth,
} from '@/lib/calendar-date';
import { toISODateIST } from '@/lib/paise';

describe('calendar picker date-only logic', () => {
  it('accepts actual calendar days, including leap years, but rejects rolled dates', () => {
    expect(parseCalendarDate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    for (const invalid of [
      '',
      '2025-02-29',
      '1900-02-29',
      '2026-04-31',
      '2026-13-01',
      '2026-01-00',
      '0000-01-01',
      '2026-1-1',
    ]) {
      expect(parseCalendarDate(invalid)).toBeNull();
    }
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
  });

  it('lists each day exactly once with correct weekday placement and complete rows', () => {
    const weeks = calendarWeeks(2024, 2);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0]).toEqual([null, null, null, null, '2024-02-01', '2024-02-02', '2024-02-03']);
    expect(weeks.flat().filter(Boolean)).toEqual(
      Array.from({ length: 29 }, (_, i) => calendarDate(2024, 2, i + 1)),
    );
    expect(calendarWeeks(2026, 8)).toHaveLength(6);
  });

  it('changes months across years and stays within supported date bounds', () => {
    expect(shiftCalendarMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftCalendarMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftCalendarMonth({ year: 1, month: 1 }, -1)).toEqual({ year: 1, month: 1 });
    expect(shiftCalendarMonth({ year: 9999, month: 12 }, 1)).toEqual({ year: 9999, month: 12 });
  });

  it('honors inclusive limits for valuation dates and statement due dates', () => {
    const min = '2026-12-15',
      max = '2027-01-05';
    expect(dateAllowed(min, min, max)).toBe(true);
    expect(dateAllowed(max, min, max)).toBe(true);
    expect(dateAllowed('2026-12-14', min, max)).toBe(false);
    expect(dateAllowed('2027-01-06', min, max)).toBe(false);
    expect(monthAllowed({ year: 2026, month: 11 }, min, max)).toBe(false);
    expect(monthAllowed({ year: 2027, month: 1 }, min, max)).toBe(true);
    expect(clampDate('2026-10-20', min, max)).toBe(min);
  });

  it('formats selected calendar dates without timezone conversion', () => {
    expect(formatCalendarDate('2026-12-25')).toBe('25 Dec 2026');
    expect(formatCalendarDate('')).toBe('');
    expect(formatCalendarDate('2026-02-30')).toBe('');
    expect(toISODateIST(new Date('2026-12-24T18:29:59.999Z'))).toBe('2026-12-24');
    expect(toISODateIST(new Date('2026-12-24T18:30:00Z'))).toBe('2026-12-25');
    expect(toISODateIST(new Date('2026-03-08T18:30:00Z'))).toBe('2026-03-09');
  });
});
