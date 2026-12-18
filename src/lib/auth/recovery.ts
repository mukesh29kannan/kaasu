import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '@/lib/db/errors';
import { connectDB, withDbTransaction } from '@/lib/db/mongoose';
import { UserModel } from '@/models/User';
import { recordAuditLog } from '@/services/audit.service';
import { hashPassword } from './password';

export const recoveryMessage =
  'If an account exists for this email, a reset link has been sent. Check your inbox and spam folder. The link expires in 30 minutes.';

export async function requestPasswordRecovery(
  email: string,
): Promise<{ message: string; devResetToken?: string }> {
  const development =
    process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_RESET_TOKEN === 'true';
  if (
    !development &&
    (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM || !process.env.AUTH_URL)
  ) {
    throw new AppError(
      'Password recovery is temporarily unavailable. Please contact the site owner.',
      503,
      'RECOVERY_UNAVAILABLE',
    );
  }
  await connectDB();
  const user = await UserModel.findOne({ email });
  if (!user) return { message: recoveryMessage };
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  await withDbTransaction(async (session) => {
    await UserModel.updateOne(
      { _id: user._id },
      { $set: { resetTokenHash: tokenHash, resetTokenExpiresAt: new Date(Date.now() + 1800000) } },
      { session },
    );
    await recordAuditLog({
      userId: user._id,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'User',
      entityId: user._id,
      session,
    });
  });
  if (development)
    return {
      message:
        'Development recovery link generated. This mode must not be enabled on a public server.',
      devResetToken: token,
    };
  const url = new URL('/reset-password', process.env.AUTH_URL);
  url.searchParams.set('token', token);
  try {
    const response = await fetch(process.env.EMAIL_API_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `password-reset/${tokenHash}`,
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [email],
        subject: 'Reset your Kaasu password',
        text: `Reset your Kaasu password using this private link:\n\n${url.toString()}\n\nIt expires in 30 minutes and can be used once. If you did not request this, ignore this email.`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Email delivery rejected');
  } catch {
    // Revoke only the token for this failed send, preserving any newer request.
    await UserModel.updateOne(
      { _id: user._id, resetTokenHash: tokenHash },
      { $set: { resetTokenHash: null, resetTokenExpiresAt: null } },
    );
    throw new AppError(
      'We could not send the recovery email. Please try again later.',
      503,
      'EMAIL_UNAVAILABLE',
    );
  }
  return { message: recoveryMessage };
}

export async function completePasswordRecovery(token: string, password: string): Promise<void> {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const passwordHash = await hashPassword(password);
  await withDbTransaction(async (session) => {
    const user = await UserModel.findOneAndUpdate(
      { resetTokenHash: tokenHash, resetTokenExpiresAt: { $gt: new Date() } },
      {
        $set: { passwordHash, resetTokenHash: null, resetTokenExpiresAt: null },
        $inc: { tokenVersion: 1 },
      },
      { session, new: true },
    );
    if (!user)
      throw new AppError(
        'This reset link is invalid or has expired. Request a new link.',
        400,
        'INVALID_RESET_TOKEN',
      );
    await recordAuditLog({
      userId: user._id,
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'User',
      entityId: user._id,
      session,
    });
  });
}
