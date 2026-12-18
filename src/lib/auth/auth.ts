import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { authConfig } from './auth.config';
import { connectDB } from '@/lib/db/mongoose';
import { UserModel } from '@/models/User';
import { verifyPassword } from './password';
import { enforceRateLimit } from './rate-limit';
import { loginSchema } from '@/lib/validations/schemas';
import { recordAuditLog } from '@/services/audit.service';

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
        rememberMe: { label: 'Remember Me', type: 'text' },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse({
          email: credentials?.email,
          password: credentials?.password,
          rememberMe:
            credentials?.rememberMe === undefined
              ? true
              : credentials.rememberMe === true || credentials.rememberMe === 'true',
        });

        if (!parsed.success) {
          return null;
        }

        // Brute-force protection per email address
        try {
          await enforceRateLimit(`auth:login:${parsed.data.email}`, 12, 15 * 60 * 1000);
        } catch {
          return null;
        }

        await connectDB();

        const user = await UserModel.findOne({ email: parsed.data.email }).select('+passwordHash');
        if (!user) {
          return null;
        }

        const isValid = await verifyPassword(user.passwordHash, parsed.data.password);
        if (!isValid) {
          return null;
        }

        await recordAuditLog({
          userId: user._id,
          action: 'USER_LOGIN',
          entityType: 'User',
          entityId: user._id,
        }).catch(() => {
          // Non-blocking audit log on login
        });

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          tokenVersion: user.tokenVersion,
          rememberMe: parsed.data.rememberMe,
        };
      },
    }),
  ],
});
