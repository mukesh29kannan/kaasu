import type mongoose from 'mongoose';
import type { ClientSession } from 'mongoose';
import { AccountModel } from '@/models/Account';
import { CategoryModel } from '@/models/Category';
import { UserSettingsModel } from '@/models/UserSettings';

export const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Food', color: '#E11D48', icon: 'utensils' },
  { name: 'Transport', color: '#2563EB', icon: 'car' },
  { name: 'Shopping', color: '#9333EA', icon: 'shopping-bag' },
  { name: 'Utilities', color: '#D97706', icon: 'zap' },
  { name: 'Rent', color: '#059669', icon: 'home' },
  { name: 'Subscriptions', color: '#4F46E5', icon: 'repeat' },
  { name: 'Health', color: '#0D9488', icon: 'heart-pulse' },
  { name: 'Entertainment', color: '#EA580C', icon: 'film' },
  { name: 'Travel', color: '#0284C7', icon: 'plane' },
  { name: 'Education', color: '#6366F1', icon: 'graduation-cap' },
  { name: 'Other Expenses', color: '#64748B', icon: 'circle-ellipsis' },
] as const;

export const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Salary', color: '#059669', icon: 'briefcase' },
  { name: 'Freelance', color: '#0D9488', icon: 'laptop' },
  { name: 'Business', color: '#10B981', icon: 'building-2' },
  { name: 'Interest', color: '#2563EB', icon: 'percent' },
  { name: 'Refunds', color: '#D97706', icon: 'rotate-ccw' },
  { name: 'Other Income', color: '#64748B', icon: 'plus-circle' },
] as const;

/**
 * Seeds a newly registered user's financial workspace inside a transaction:
 * - Default opening account
 * - Default expense & income categories
 * - UserSettings (INR / en-IN / Asia/Kolkata / dark)
 */
export async function initializeUserWorkspace(
  userId: mongoose.Types.ObjectId,
  options: {
    openingAccountName: string;
    openingBalancePaise: number;
  },
  session?: ClientSession,
): Promise<void> {
  const [defaultAccount] = await AccountModel.create(
    [
      {
        userId,
        name: options.openingAccountName || 'Primary Bank',
        type: 'bank',
        openingBalancePaise: options.openingBalancePaise,
        currentBalancePaise: options.openingBalancePaise,
        currency: 'INR',
        isDefault: true,
        isArchived: false,
      },
    ],
    { session },
  );

  const categoryDocs = [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
      userId,
      name: c.name,
      kind: 'expense' as const,
      color: c.color,
      icon: c.icon,
      isSystem: true,
      isArchived: false,
    })),
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
      userId,
      name: c.name,
      kind: 'income' as const,
      color: c.color,
      icon: c.icon,
      isSystem: true,
      isArchived: false,
    })),
  ];

  await CategoryModel.insertMany(categoryDocs, { session });

  await UserSettingsModel.create(
    [
      {
        userId,
        theme: 'dark',
        currency: 'INR',
        locale: 'en-IN',
        timezone: 'Asia/Kolkata',
        defaultAccountId: defaultAccount?._id ?? null,
        showPaise: true,
      },
    ],
    { session },
  );
}
