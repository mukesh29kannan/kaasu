import { dbAll } from '@/lib/db/mongoose';
import mongoose from 'mongoose';
import { UserModel } from '@/models/User';
import { UserSettingsModel } from '@/models/UserSettings';
import { AccountModel } from '@/models/Account';
import { connectDB, withDbTransaction } from '@/lib/db/mongoose';
import { NotFoundError } from '@/lib/db/errors';
import { parseRupeesToPaise } from '@/lib/money/paise';
import { recordAuditLog } from './audit.service';
import type { ThemePreference } from '@/types/finance';

export interface UserSettingsDTO {
  name: string;
  email: string;
  theme: ThemePreference;
  currency: 'INR';
  locale: 'en-IN';
  timezone: string;
  defaultAccountId: string | null;
  showPaise: boolean;
  monthlyBudgetPaise: number | null;
}

export async function getUserSettings(userId: string): Promise<UserSettingsDTO> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  const [user, settings, defaultAccount] = await dbAll([
    () => UserModel.findById(userObjId).select('name email').lean(),
    () => UserSettingsModel.findOne({ userId: userObjId }).lean(),
    () =>
      AccountModel.findOne({ userId: userObjId, isDefault: true, isArchived: false })
        .select('_id')
        .lean(),
  ]);

  if (!user) throw new NotFoundError('User not found');

  return {
    name: user.name,
    email: user.email,
    theme: settings?.theme ?? 'system',
    currency: 'INR',
    locale: 'en-IN',
    timezone: settings?.timezone ?? 'Asia/Kolkata',
    defaultAccountId: defaultAccount?._id.toString() ?? null,
    showPaise: settings?.showPaise ?? true,
    monthlyBudgetPaise: settings?.monthlyBudgetPaise ?? null,
  };
}

async function applyUserSettings(
  userId: string,
  input: {
    name?: string;
    theme?: ThemePreference;
    defaultAccountId?: string | null;
    showPaise?: boolean;
    monthlyBudgetRupees?: string | null;
  },
): Promise<UserSettingsDTO> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);

  if (input.name !== undefined) {
    await UserModel.updateOne({ _id: userObjId }, { $set: { name: input.name.trim() } });
  }

  const settingsUpdate: Record<string, unknown> = {};
  if (input.theme !== undefined) settingsUpdate.theme = input.theme;
  if (input.showPaise !== undefined) settingsUpdate.showPaise = input.showPaise;
  if (input.defaultAccountId !== undefined) {
    if (input.defaultAccountId === null) {
      settingsUpdate.defaultAccountId = null;
      await AccountModel.updateMany({ userId: userObjId }, { $set: { isDefault: false } });
    } else {
      const acc = await AccountModel.findOne({
        _id: new mongoose.Types.ObjectId(input.defaultAccountId),
        userId: userObjId,
        isArchived: false,
      });
      if (!acc) throw new NotFoundError('Default account not found');
      settingsUpdate.defaultAccountId = acc._id;
      await AccountModel.updateMany({ userId: userObjId }, { $set: { isDefault: false } });
      await AccountModel.updateOne({ _id: acc._id }, { $set: { isDefault: true } });
    }
  }
  if (input.monthlyBudgetRupees !== undefined) {
    settingsUpdate.monthlyBudgetPaise = input.monthlyBudgetRupees
      ? parseRupeesToPaise(input.monthlyBudgetRupees, { allowZero: true })
      : null;
  }

  if (Object.keys(settingsUpdate).length > 0) {
    await UserSettingsModel.findOneAndUpdate(
      { userId: userObjId },
      { $set: settingsUpdate },
      { upsert: true, new: true },
    );
  }

  await recordAuditLog({
    userId: userObjId,
    action: 'SETTINGS_UPDATED',
    entityType: 'UserSettings',
    metadata: { updatedFields: Object.keys(input) },
  });

  return getUserSettings(userId);
}

async function applyRevokeAllUserSessions(userId: string): Promise<void> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  await UserModel.updateOne({ _id: userObjId }, { $inc: { tokenVersion: 1 } });
  await recordAuditLog({
    userId: userObjId,
    action: 'ALL_SESSIONS_REVOKED',
    entityType: 'User',
    entityId: userObjId,
  });
}

export async function updateUserSettings(
  userId: string,
  input: Parameters<typeof applyUserSettings>[1],
): Promise<UserSettingsDTO> {
  return withDbTransaction(() => applyUserSettings(userId, input));
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  return withDbTransaction(() => applyRevokeAllUserSessions(userId));
}
