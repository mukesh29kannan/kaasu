import { createHmac, timingSafeEqual } from 'node:crypto';

export interface MobileTokenPayload {
  sub: string;
  tv: number;
  iat: number;
  exp: number;
}

const DEFAULT_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const HEADER_B64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'KAASU-MOBILE' })).toString(
  'base64url',
);

function getSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('AUTH_SECRET must be configured for mobile authentication');
  }
  return secret;
}

function signInput(input: string, secret: string): string {
  return createHmac('sha256', secret).update(input).digest('base64url');
}

export function issueMobileToken(
  userId: string,
  tokenVersion: number,
  ttlSeconds: number = DEFAULT_TTL_SECONDS,
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: MobileTokenPayload = {
    sub: userId,
    tv: tokenVersion,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${HEADER_B64}.${payloadB64}`;
  const sig = signInput(signingInput, getSecret());
  return `${signingInput}.${sig}`;
}

export function verifyMobileToken(token: string): MobileTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64 || headerB64 !== HEADER_B64) return null;

  let expectedSig: string;
  try {
    expectedSig = signInput(`${headerB64}.${payloadB64}`, getSecret());
  } catch {
    return null;
  }

  const providedBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as Partial<MobileTokenPayload>;
    if (
      typeof parsed.sub !== 'string' ||
      !parsed.sub ||
      typeof parsed.tv !== 'number' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number'
    ) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec >= parsed.exp) {
      return null;
    }
    return {
      sub: parsed.sub,
      tv: parsed.tv,
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}
