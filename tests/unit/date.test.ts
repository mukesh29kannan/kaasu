import { describe, it, expect } from 'vitest';
import {
  parseDateInputIST,
  toISODateIST,
  getDayBoundsInTz,
  getRangeMonthKeys,
} from '@/lib/utils/date';
import { dateStringSchema } from '@/lib/validations/schemas';
describe('financial calendar dates', () => {
  it.each(['2026-02-31', '2026-02-29', '2026-13-01', '2026-00-10', '2026-04-31'])(
    'rejects impossible date %s',
    (date) => {
      expect(() => parseDateInputIST(date)).toThrow();
      expect(dateStringSchema.safeParse(date).success).toBe(false);
    },
  );
  it('retains valid leap day and IST day boundaries', () => {
    expect(toISODateIST(parseDateInputIST('2024-02-29'))).toBe('2024-02-29');
    const bounds = getDayBoundsInTz(parseDateInputIST('2026-12-17'));
    expect(bounds.start.toISOString()).toBe('2026-12-16T18:30:00.000Z');
    expect(bounds.end.toISOString()).toBe('2026-12-17T18:29:59.999Z');
  });
  it('builds historical range buckets rather than anchoring them to today', () => {
    expect(
      getRangeMonthKeys(parseDateInputIST('2025-11-05'), parseDateInputIST('2026-02-01')).map(
        (m) => m.key,
      ),
    ).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(() =>
      getRangeMonthKeys(parseDateInputIST('2023-01-01'), parseDateInputIST('2026-01-01')),
    ).toThrow(/24 calendar months/);
  });
});
