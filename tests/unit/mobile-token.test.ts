import { describe, it, expect, beforeEach } from 'vitest';
import { issueMobileToken, verifyMobileToken } from '@/lib/auth/mobile-token';

describe('Mobile Bearer Token Auth', () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = 'test-kaasu-mobile-auth-secret-32-bytes-minimum';
  });

  it('issues and verifies a valid token with userId and tokenVersion', () => {
    const token = issueMobileToken('507f1f77bcf86cd799439011', 2, 3600);
    const payload = verifyMobileToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe('507f1f77bcf86cd799439011');
    expect(payload?.tv).toBe(2);
  });

  it('rejects tampered tokens and expired tokens', () => {
    const token = issueMobileToken('507f1f77bcf86cd799439011', 0, 3600);
    const [h, p, s] = token.split('.');
    const tampered = `${h}.${p}.${s?.slice(0, -1)}X`;
    expect(verifyMobileToken(tampered)).toBeNull();

    const expired = issueMobileToken('507f1f77bcf86cd799439011', 0, -5);
    expect(verifyMobileToken(expired)).toBeNull();
  });
});
