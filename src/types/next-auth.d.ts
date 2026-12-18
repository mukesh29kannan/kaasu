import type { DefaultSession } from 'next-auth';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      tokenVersion: number;
      sessionExpiresAt?: number;
    } & DefaultSession['user'];
  }

  interface User {
    id?: string;
    tokenVersion?: number;
    rememberMe?: boolean;
  }
}
