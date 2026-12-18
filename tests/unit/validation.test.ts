import { it, expect, afterEach, vi } from 'vitest';
import { assertSameOrigin } from '@/lib/api/origin';
import { transactionQuerySchema, updateSettingsSchema } from '@/lib/validations/schemas';
afterEach(() => vi.unstubAllEnvs());
it('accepts the configured public origin behind an internal application host', () => {
  vi.stubEnv('AUTH_URL', 'https://money.example');
  expect(() =>
    assertSameOrigin(
      new Request('http://localhost:3000/api/transactions', {
        headers: { origin: 'https://money.example' },
      }),
    ),
  ).not.toThrow();
  expect(() =>
    assertSameOrigin(
      new Request('http://localhost:3000/api/transactions', {
        headers: { origin: 'https://evil.example' },
      }),
    ),
  ).toThrow(/same site/);
});
it.each([
  { page: 'Infinity' },
  { limit: '2.5' },
  { sortBy: '$where' },
  { startDate: '2026-12-20', endDate: '2026-12-01' },
  { accountId: 'no' },
])('rejects malformed transaction queries %j', (query) => {
  expect(transactionQuerySchema.safeParse(query).success).toBe(false);
});
it('rejects negative and malformed budgets before updating preferences', () => {
  expect(updateSettingsSchema.safeParse({ monthlyBudgetRupees: '-1' }).success).toBe(false);
  expect(updateSettingsSchema.safeParse({ monthlyBudgetRupees: 'unknown' }).success).toBe(false);
  expect(updateSettingsSchema.safeParse({ monthlyBudgetRupees: '0' }).success).toBe(true);
});
