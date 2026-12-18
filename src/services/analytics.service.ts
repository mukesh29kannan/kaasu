import { dbAll } from '@/lib/db/mongoose';
import mongoose from 'mongoose';
import { TransactionModel } from '@/models/Transaction';
import { CategoryModel } from '@/models/Category';
import { connectDB } from '@/lib/db/mongoose';
import { addPaise } from '@/lib/money/paise';
import {
  calculateExpenseTotal,
  calculateIncomeTotal,
  calculateObligationTotals,
} from '@/lib/money/accounting';
import {
  DEFAULT_TIMEZONE,
  getDayBoundsInTz,
  getMonthBoundsInTz,
  getRecentMonthKeys,
  parseDateInputIST,
  toISODateIST,
  toYearMonthIST,
} from '@/lib/utils/date';
import { listObligations } from './obligation.service';
import { listLoansWithOverview } from './loan.service';

export interface AnalyticsDTO {
  period: {
    months: number;
    startDate: string;
    endDate: string;
    timezone: string;
  };
  totals: {
    incomePaise: number;
    expensePaise: number;
    netSavingsPaise: number;
    emiOutflowPaise: number;
  };
  monthlyComparison: Array<{
    monthKey: string;
    label: string;
    incomePaise: number;
    expensePaise: number;
    emiOutflowPaise: number;
  }>;
  expenseByCategory: Array<{
    categoryId: string;
    categoryName: string;
    color: string;
    totalPaise: number;
    percentage: number;
  }>;
  incomeByCategory: Array<{
    categoryId: string;
    categoryName: string;
    color: string;
    totalPaise: number;
    percentage: number;
  }>;
  dailySpending: Array<{
    date: string;
    totalPaise: number;
  }>;
  largestExpenses: Array<{
    id: string;
    description: string;
    date: string;
    amountPaise: number;
    categoryName: string;
  }>;
  lendingVsBorrowing: {
    totalLentPaise: number;
    totalBorrowedPaise: number;
    outstandingReceivablesPaise: number;
    outstandingPayablesPaise: number;
  };
  loanOverview: {
    activeLoanCount: number;
    monthlyEmiObligationPaise: number;
    overdueCount: number;
    paidCount: number;
    totalKnownOutstandingPaise: number | null;
    hasUnknownPrincipal: boolean;
  };
}

export async function getAnalyticsReport(
  userId: string,
  options: { months?: number; startDate?: string; endDate?: string } = {},
  now: Date = new Date(),
): Promise<AnalyticsDTO> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  const months = Math.min(24, Math.max(1, options.months ?? 6));

  const monthKeys = getRecentMonthKeys(months, now, DEFAULT_TIMEZONE);
  const firstMonth = monthKeys[0]!;
  const lastMonth = monthKeys[monthKeys.length - 1]!;

  const rangeStart = options.startDate
    ? getDayBoundsInTz(parseDateInputIST(options.startDate)).start
    : getMonthBoundsInTz(firstMonth.year, firstMonth.month, DEFAULT_TIMEZONE).start;
  const rangeEnd = options.endDate
    ? getDayBoundsInTz(parseDateInputIST(options.endDate)).end
    : getMonthBoundsInTz(lastMonth.year, lastMonth.month, DEFAULT_TIMEZONE).end;

  const [txDocs, categoryDocs, obligations, loansOverview] = await dbAll([
    () =>
      TransactionModel.find({
        userId: userObjId,
        date: { $gte: rangeStart, $lte: rangeEnd },
        isReversed: false,
      })
        .sort({ date: 1 })
        .lean(),
    () => CategoryModel.find({ userId: userObjId }).select('name color kind').lean(),
    () => listObligations(userId),
    () => listLoansWithOverview(userId, now),
  ]);

  const catMap = new Map(
    categoryDocs.map((c) => [c._id.toString(), { name: c.name, color: c.color }]),
  );

  // Initialize monthly buckets
  const monthBuckets = new Map<
    string,
    { label: string; incomePaise: number; expensePaise: number; emiOutflowPaise: number }
  >();
  for (const mk of monthKeys) {
    monthBuckets.set(mk.key, {
      label: mk.label,
      incomePaise: 0,
      expensePaise: 0,
      emiOutflowPaise: 0,
    });
  }

  const expCatMap = new Map<string, { categoryName: string; color: string; totalPaise: number }>();
  const incCatMap = new Map<string, { categoryName: string; color: string; totalPaise: number }>();
  const dailyMap = new Map<string, number>();

  let emiOutflowPaise = 0;

  for (const tx of txDocs) {
    const mk = toYearMonthIST(tx.date, DEFAULT_TIMEZONE);
    const bucket = monthBuckets.get(mk);

    if (tx.type === 'income') {
      if (bucket) bucket.incomePaise = addPaise(bucket.incomePaise, tx.amountPaise);
      const cid = tx.categoryId?.toString() ?? 'uncategorized';
      const meta = tx.categoryId
        ? (catMap.get(cid) ?? { name: 'Other Income', color: '#22C55E' })
        : { name: 'Other Income', color: '#22C55E' };
      const prev = incCatMap.get(cid);
      incCatMap.set(cid, {
        categoryName: meta.name,
        color: meta.color,
        totalPaise: addPaise(prev?.totalPaise ?? 0, tx.amountPaise),
      });
    } else if (tx.type === 'expense') {
      if (bucket) bucket.expensePaise = addPaise(bucket.expensePaise, tx.amountPaise);
      const cid = tx.categoryId?.toString() ?? 'uncategorized';
      const meta = tx.categoryId
        ? (catMap.get(cid) ?? { name: 'Uncategorized', color: '#64748B' })
        : { name: 'Uncategorized', color: '#64748B' };
      const prev = expCatMap.get(cid);
      expCatMap.set(cid, {
        categoryName: meta.name,
        color: meta.color,
        totalPaise: addPaise(prev?.totalPaise ?? 0, tx.amountPaise),
      });

      const dayKey = toISODateIST(tx.date, DEFAULT_TIMEZONE);
      dailyMap.set(dayKey, addPaise(dailyMap.get(dayKey) ?? 0, tx.amountPaise));
    } else if (tx.type === 'emi_payment') {
      emiOutflowPaise = addPaise(emiOutflowPaise, tx.amountPaise);
      if (typeof tx.interestComponentPaise === 'number' && tx.interestComponentPaise > 0) {
        const previous = expCatMap.get('loan-interest');
        expCatMap.set('loan-interest', {
          categoryName: 'Loan interest',
          color: '#c78062',
          totalPaise: addPaise(previous?.totalPaise ?? 0, tx.interestComponentPaise),
        });
        const dayKey = toISODateIST(tx.date, DEFAULT_TIMEZONE);
        dailyMap.set(dayKey, addPaise(dailyMap.get(dayKey) ?? 0, tx.interestComponentPaise));
      }
      if (bucket) {
        bucket.emiOutflowPaise = addPaise(bucket.emiOutflowPaise, tx.amountPaise);
        if (typeof tx.interestComponentPaise === 'number' && tx.interestComponentPaise > 0) {
          bucket.expensePaise = addPaise(bucket.expensePaise, tx.interestComponentPaise);
        }
      }
    }
  }

  const ledgerTxs = txDocs.map((t) => ({
    type: t.type,
    amountPaise: t.amountPaise,
    accountId: t.accountId.toString(),
    interestComponentPaise: t.interestComponentPaise ?? null,
    isReversed: t.isReversed,
  }));

  const incomePaise = calculateIncomeTotal(ledgerTxs);
  const expensePaise = calculateExpenseTotal(ledgerTxs);

  const expenseByCategory = Array.from(expCatMap.entries())
    .map(([categoryId, data]) => ({
      categoryId,
      ...data,
      percentage: expensePaise > 0 ? Math.round((data.totalPaise / expensePaise) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalPaise - a.totalPaise);

  const incomeByCategory = Array.from(incCatMap.entries())
    .map(([categoryId, data]) => ({
      categoryId,
      ...data,
      percentage: incomePaise > 0 ? Math.round((data.totalPaise / incomePaise) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalPaise - a.totalPaise);

  const dailySpending = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, totalPaise]) => ({ date, totalPaise }));

  const largestExpenses = txDocs
    .filter(
      (t) =>
        t.type === 'expense' || (t.type === 'emi_payment' && (t.interestComponentPaise ?? 0) > 0),
    )
    .map((t) => ({
      ...t,
      amountPaise: t.type === 'emi_payment' ? t.interestComponentPaise! : t.amountPaise,
      description: t.type === 'emi_payment' ? `${t.description} (interest)` : t.description,
    }))
    .sort((a, b) => b.amountPaise - a.amountPaise)
    .slice(0, 6)
    .map((t) => ({
      id: t._id.toString(),
      description: t.description,
      date: t.date.toISOString(),
      amountPaise: t.amountPaise,
      categoryName:
        t.type === 'emi_payment'
          ? 'Loan interest'
          : t.categoryId
            ? (catMap.get(t.categoryId.toString())?.name ?? 'Uncategorized')
            : 'Uncategorized',
    }));

  const obTotals = calculateObligationTotals(
    obligations.map((o) => ({
      id: o.id,
      personId: o.personId,
      direction: o.direction,
      originalAmountPaise: o.originalAmountPaise,
      repaidAmountPaise: o.repaidAmountPaise,
      remainingAmountPaise: o.remainingAmountPaise,
      expectedRepaymentDate: o.expectedRepaymentDate,
      status: o.status,
    })),
  );

  return {
    period: {
      months,
      startDate: toISODateIST(rangeStart, DEFAULT_TIMEZONE),
      endDate: toISODateIST(rangeEnd, DEFAULT_TIMEZONE),
      timezone: DEFAULT_TIMEZONE,
    },
    totals: {
      incomePaise,
      expensePaise,
      netSavingsPaise: incomePaise - expensePaise,
      emiOutflowPaise,
    },
    monthlyComparison: Array.from(monthBuckets.entries()).map(([monthKey, data]) => ({
      monthKey,
      ...data,
    })),
    expenseByCategory,
    incomeByCategory,
    dailySpending,
    largestExpenses,
    lendingVsBorrowing: {
      totalLentPaise: obTotals.totalLentPaise,
      totalBorrowedPaise: obTotals.totalBorrowedPaise,
      outstandingReceivablesPaise: obTotals.outstandingReceivablesPaise,
      outstandingPayablesPaise: obTotals.outstandingPayablesPaise,
    },
    loanOverview: {
      activeLoanCount: loansOverview.summary.activeLoanCount,
      monthlyEmiObligationPaise: loansOverview.summary.monthlyEmiObligationPaise,
      overdueCount: loansOverview.summary.overdueCount,
      paidCount: loansOverview.summary.paidCount,
      totalKnownOutstandingPaise: loansOverview.summary.totalKnownOutstandingPaise,
      hasUnknownPrincipal: loansOverview.summary.hasUnknownPrincipal,
    },
  };
}
