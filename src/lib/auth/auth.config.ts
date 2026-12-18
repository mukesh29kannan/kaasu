import type { NextAuthConfig } from 'next-auth';

const PROTECTED_PREFIXES = [
  '/home',
  '/activity',
  '/people',
  '/lending',
  '/borrowing',
  '/loans',
  '/insights',
  '/settings',
];

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

/**
 * Edge-safe Auth.js configuration (used by Next.js middleware).
 * Does NOT import Mongoose or native Argon2 bindings.
 */
export const authConfig = {
  pages: {
    signIn: '/login',
    error: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // Upper bound; rememberMe=false enforces 12h expiry in jwt/session
  },
  trustHost: true,
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const expiresAt = auth?.user?.sessionExpiresAt;
      const isExpired = typeof expiresAt === 'number' && Date.now() > expiresAt;
      const isLoggedIn = Boolean(auth?.user) && !isExpired;
      const { pathname } = nextUrl;

      const isProtected = PROTECTED_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
      );

      if (isProtected) {
        if (isLoggedIn) return true;
        return false; // Redirects automatically to /login with callbackUrl
      }

      return true;
    },
    jwt({ token, user, trigger, session }) {
      if (trigger === 'update' && typeof session?.name === 'string')
        token.name = session.name.trim().slice(0, 80);
      if (user) {
        token.sub = user.id;
        token.name = user.name;
        token.email = user.email;
        token.tokenVersion = user.tokenVersion ?? 0;
        const duration = user.rememberMe === false ? TWELVE_HOURS_MS : THIRTY_DAYS_MS;
        token.sessionExpiresAt = Date.now() + duration;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.tokenVersion = typeof token.tokenVersion === 'number' ? token.tokenVersion : 0;
        if (typeof token.sessionExpiresAt === 'number') {
          session.user.sessionExpiresAt = token.sessionExpiresAt;
        }
      }
      return session;
    },
  },
  providers: [],
} satisfies NextAuthConfig;
