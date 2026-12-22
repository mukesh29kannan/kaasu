import { z } from 'zod';
import { parseDateInputIST } from '@/lib/utils/date';
import { parseRupeesToPaise } from '@/lib/money/paise';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const objectIdSchema = z.string().trim().regex(objectIdRegex, 'Invalid identifier format');

/**
 * Accepts either a rupee decimal string (e.g. "1250.75", "₹1,000") or positive integer paise
 * when `amountPaise` is directly provided.
 */
export const rupeeAmountStringSchema = z
  .string()
  .trim()
  .min(1, 'Amount is required')
  .refine(
    (val) => {
      try {
        parseRupeesToPaise(val);
        return true;
      } catch {
        return false;
      }
    },
    { message: 'Enter a valid positive INR amount (up to 2 decimal places)' },
  );

export const signedRupeeAmountStringSchema = z
  .string()
  .trim()
  .min(1, 'Amount is required')
  .refine(
    (val) => {
      try {
        parseRupeesToPaise(val, { allowNegative: true, allowZero: true });
        return true;
      } catch {
        return false;
      }
    },
    { message: 'Enter a valid INR amount (up to 2 decimal places)' },
  );

export const dateStringSchema = z
  .string()
  .trim()
  .min(1, 'Date is required')
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a calendar date in YYYY-MM-DD format')
  .refine(
    (val) => {
      try {
        return !Number.isNaN(parseDateInputIST(val).getTime());
      } catch {
        return false;
      }
    },
    {
      message: 'Enter a valid date',
    },
  );

// --- Auth ---

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(128, 'Password is too long'),
  rememberMe: z.boolean().optional().default(true),
});

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long')
    .refine((v) => /[A-Z]/.test(v) && /[a-z]/.test(v) && /\d/.test(v), {
      message: 'Password must include uppercase, lowercase, and a number',
    }),
  openingAccountName: z.string().trim().min(1).max(80).optional().default('Primary Bank'),
  openingBalanceRupees: z
    .string()
    .trim()
    .optional()
    .default('0')
    .refine(
      (val) => {
        if (!val) return true;
        try {
          parseRupeesToPaise(val, { allowNegative: false, allowZero: true });
          return true;
        } catch {
          return false;
        }
      },
      { message: 'Opening balance must be a non-negative INR amount' },
    ),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, 'Invalid reset token'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .refine((v) => /[A-Z]/.test(v) && /[a-z]/.test(v) && /\d/.test(v), {
      message: 'Password must include uppercase, lowercase, and a number',
    }),
});

// --- Accounts ---

const optionalNonNegativeRupeeSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v === undefined ? undefined : v === '' ? null : v))
  .refine(
    (val) => {
      if (val === undefined || val === null) return true;
      try {
        parseRupeesToPaise(val, { allowNegative: false, allowZero: true });
        return true;
      } catch {
        return false;
      }
    },
    { message: 'Enter a valid non-negative INR amount (up to 2 decimal places)' },
  );

const optionalDayOfMonthSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === undefined) return undefined;
    if (v === '' || v === null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : Number.NaN;
  })
  .refine((v) => v === undefined || v === null || (Number.isInteger(v) && v >= 1 && v <= 31), {
    message: 'Day of month must be an integer between 1 and 31',
  });

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(80),
  type: z.enum(['bank', 'cash', 'upi', 'wallet', 'credit_card', 'investment']),
  openingBalanceRupees: signedRupeeAmountStringSchema.default('0'),
  institution: z.string().trim().max(80).optional().or(z.literal('')),
  last4: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, 'Last 4 digits must be 4 numbers')
    .optional()
    .or(z.literal('')),
  creditLimitRupees: optionalNonNegativeRupeeSchema,
  billingDay: optionalDayOfMonthSchema,
  dueDay: optionalDayOfMonthSchema,
  isDefault: z.boolean().optional().default(false),
});

export const updateAccountSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  type: z.enum(['bank', 'cash', 'upi', 'wallet', 'credit_card', 'investment']).optional(),
  institution: z.string().trim().max(80).optional().or(z.literal('')),
  last4: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, 'Last 4 digits must be 4 numbers')
    .optional()
    .or(z.literal('')),
  creditLimitRupees: optionalNonNegativeRupeeSchema,
  billingDay: optionalDayOfMonthSchema,
  dueDay: optionalDayOfMonthSchema,
  isDefault: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  statement: z
    .object({
      statementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      remainingRupees: z.string().refine((v) => {
        try {
          parseRupeesToPaise(v, { allowZero: true });
          return true;
        } catch {
          return false;
        }
      }, 'Enter a valid amount'),
    })
    .refine(
      (v) =>
        [v.statementDate, v.dueDate].every((d) => {
          const date = new Date(d + 'T00:00:00Z');
          return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === d;
        }) && v.dueDate >= v.statementDate,
      'Enter valid statement and due dates',
    )
    .nullable()
    .optional(),
});

// --- Categories ---

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  kind: z.enum(['expense', 'income']),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code')
    .default('#D4AF6A'),
  icon: z.string().trim().min(1).max(40).default('tag'),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  icon: z.string().trim().min(1).max(40).optional(),
  isArchived: z.boolean().optional(),
});

// --- Transactions ---

export const createTransactionSchema = z
  .object({
    type: z.enum(['expense', 'income', 'transfer', 'adjustment']),
    amountRupees: signedRupeeAmountStringSchema,
    date: dateStringSchema,
    accountId: objectIdSchema,
    toAccountId: objectIdSchema.optional().nullable(),
    categoryId: objectIdSchema.optional().nullable(),
    description: z.string().trim().min(1, 'Description is required').max(200),
    notes: z.string().trim().max(1000).optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    try {
      const paise = parseRupeesToPaise(data.amountRupees, {
        allowNegative: data.type === 'adjustment',
        allowZero: false,
      });
      if (data.type !== 'adjustment' && paise <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['amountRupees'],
          message: 'Amount must be greater than ₹0.00',
        });
      }
    } catch (e) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['amountRupees'],
        message: e instanceof Error ? e.message : 'Invalid amount',
      });
    }

    if (data.type === 'transfer') {
      if (!data.toAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['toAccountId'],
          message: 'Destination account is required for transfers',
        });
      } else if (data.toAccountId === data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['toAccountId'],
          message: 'Source and destination accounts must be different',
        });
      }
    }
  });

export const updateTransactionSchema = z.object({
  description: z.string().trim().min(1).max(200).optional(),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
  categoryId: objectIdSchema.optional().nullable(),
  date: dateStringSchema.optional(),
});

// --- People ---

export const createPersonSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  phone: z.string().trim().max(25).optional().or(z.literal('')),
  email: z.string().trim().email('Enter a valid email').max(160).optional().or(z.literal('')),
  description: z.string().trim().max(200).optional().or(z.literal('')),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const updatePersonSchema = createPersonSchema.partial();

// --- Lending & Borrowing ---

export const createObligationSchema = z.object({
  personId: objectIdSchema,
  accountId: objectIdSchema,
  amountRupees: rupeeAmountStringSchema,
  date: dateStringSchema,
  expectedRepaymentDate: dateStringSchema.optional().nullable().or(z.literal('')),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const createRepaymentSchema = z.object({
  obligationId: objectIdSchema,
  accountId: objectIdSchema,
  amountRupees: rupeeAmountStringSchema,
  date: dateStringSchema,
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

// --- Loans & EMI ---

export const createLoanSchema = z.object({
  lender: z.string().trim().min(1, 'Lender / bank name is required').max(120),
  name: z.string().trim().min(1, 'Loan name is required').max(120),
  loanType: z.enum(['personal', 'home', 'vehicle', 'education', 'credit_card_emi', 'other']),
  principalRupees: rupeeAmountStringSchema,
  interestRatePercent: z
    .union([z.number().min(0).max(100), z.string().trim()])
    .optional()
    .nullable()
    .transform((val) => {
      if (val === '' || val === null || val === undefined) return null;
      const n = Number(val);
      if (!Number.isFinite(n) || n < 0 || n > 100) return NaN;
      return n;
    })
    .refine((v) => v === null || !Number.isNaN(v), {
      message: 'Interest rate must be between 0 and 100',
    }),
  interestType: z.enum(['reducing', 'flat', 'unknown']).default('unknown'),
  startDate: dateStringSchema,
  tenureMonths: z
    .union([z.number().int().min(1).max(600), z.string().trim()])
    .optional()
    .nullable()
    .transform((val) => {
      if (val === '' || val === null || val === undefined) return null;
      const n = Number(val);
      if (!Number.isInteger(n) || n < 1 || n > 600) return NaN;
      return n;
    })
    .refine((v) => v === null || !Number.isNaN(v), {
      message: 'Tenure must be an integer between 1 and 600 months',
    }),
  emiAmountRupees: z
    .string()
    .trim()
    .optional()
    .nullable()
    .or(z.literal(''))
    .refine(
      (val) => {
        if (!val) return true;
        try {
          parseRupeesToPaise(val);
          return true;
        } catch {
          return false;
        }
      },
      { message: 'EMI amount must be a valid positive INR value' },
    ),
  emiDueDay: z
    .union([z.number().int().min(1).max(31), z.string().trim()])
    .optional()
    .nullable()
    .transform((val) => {
      if (val === '' || val === null || val === undefined) return null;
      const n = Number(val);
      if (!Number.isInteger(n) || n < 1 || n > 31) return NaN;
      return n;
    })
    .refine((v) => v === null || !Number.isNaN(v), {
      message: 'EMI due day must be between 1 and 31',
    }),
  firstEmiDate: dateStringSchema.optional().nullable().or(z.literal('')),
  outstandingPrincipalRupees: z
    .string()
    .trim()
    .optional()
    .nullable()
    .or(z.literal(''))
    .refine(
      (val) => {
        if (!val) return true;
        try {
          parseRupeesToPaise(val, { allowZero: true });
          return true;
        } catch {
          return false;
        }
      },
      { message: 'Outstanding principal must be a valid non-negative INR value' },
    ),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

const optionalNonNegativeMoney = z
  .string()
  .trim()
  .optional()
  .nullable()
  .or(z.literal(''))
  .refine((value) => {
    if (!value) return true;
    try {
      parseRupeesToPaise(value, { allowZero: true });
      return true;
    } catch {
      return false;
    }
  }, 'Enter a valid non-negative INR amount');

export const recordEmiPaymentSchema = z.object({
  installmentId: objectIdSchema.optional().nullable(),
  accountId: objectIdSchema,
  amountRupees: rupeeAmountStringSchema,
  date: dateStringSchema,
  principalComponentRupees: optionalNonNegativeMoney,
  interestComponentRupees: optionalNonNegativeMoney,
  isPrepayment: z.boolean().optional().default(false),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

// --- Settings ---

export const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  theme: z.enum(['dark', 'light', 'system']).optional(),
  defaultAccountId: objectIdSchema.optional().nullable(),
  showPaise: z.boolean().optional(),
  monthlyBudgetRupees: optionalNonNegativeMoney,
});

export const transactionQuerySchema = z
  .object({
    search: z.string().trim().max(200).optional(),
    type: z
      .enum([
        'expense',
        'income',
        'transfer',
        'money_lent',
        'money_borrowed',
        'repayment_received',
        'repayment_paid',
        'emi_payment',
        'adjustment',
      ])
      .optional(),
    categoryId: objectIdSchema.optional(),
    accountId: objectIdSchema.optional(),
    personId: objectIdSchema.optional(),
    loanId: objectIdSchema.optional(),
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    sortBy: z.enum(['date', 'amountPaise', 'createdAt']).default('date'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    page: z.coerce.number().finite().int().min(1).max(1000000).default(1),
    limit: z.coerce.number().finite().int().min(1).max(100).default(25),
  })
  .refine(
    (value) =>
      !value.startDate ||
      !value.endDate ||
      parseDateInputIST(value.startDate) <= parseDateInputIST(value.endDate),
    'Start date must be on or before end date',
  );

export const updateLoanMetadataSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  lender: z.string().trim().min(1).max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const analyticsQuerySchema = z
  .object({
    months: z.coerce.number().finite().int().min(1).max(24).default(6),
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
  })
  .refine(
    (value) =>
      !value.startDate ||
      !value.endDate ||
      parseDateInputIST(value.startDate) <= parseDateInputIST(value.endDate),
    'Start date must be on or before end date',
  );
export const exportQuerySchema = z
  .object({
    format: z.enum(['csv', 'json']).default('csv'),
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
  })
  .refine(
    (value) =>
      !value.startDate ||
      !value.endDate ||
      parseDateInputIST(value.startDate) <= parseDateInputIST(value.endDate),
    'Start date must be on or before end date',
  );
