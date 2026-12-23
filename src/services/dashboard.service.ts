import { dbAll } from '@/lib/db/mongoose';
import mongoose from 'mongoose';
import { AccountModel } from '@/models/Account';
import { TransactionModel } from '@/models/Transaction';
import { CategoryModel } from '@/models/Category';
import { UserSettingsModel } from '@/models/UserSettings';
import { checkDatabaseHealth, connectDB } from '@/lib/db/mongoose';
import {
  calculateExpenseTotal,
  calculateIncomeTotal,
  calculateObligationTotals,
  calculateTotalCashBalance,
} from '@/lib/money/accounting';
import { addPaise } from '@/lib/money/paise';
import {
  DEFAULT_TIMEZONE,
  getCurrentMonthBounds,
  getMonthBoundsInTz,
  getRecentMonthKeys,
  toYearMonthIST,
  toZonedDate,
} from '@/lib/utils/date';
import { format } from 'date-fns';
import { serializeAccount } from './account.service';
import { listTransactions } from './transaction.service';
import { listObligations } from './obligation.service';
import { listLoansWithOverview } from './loan.service';
import type { DashboardSummaryDTO } from '@/types/finance';

export async function getDashboardSummary(
  userId: string,
  now: Date = new Date(),
): Promise<DashboardSummaryDTO> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  const { start: monthStart, end: monthEnd } = getCurrentMonthBounds(now, DEFAULT_TIMEZONE);
  const recentMonths = getRecentMonthKeys(6, now, DEFAULT_TIMEZONE);
  const sixMonthStart = getMonthBoundsInTz(
    recentMonths[0]!.year,
    recentMonths[0]!.month,
    DEFAULT_TIMEZONE,
  ).start;

  const [
    dbConnected,
    accountDocs,
    sixMonthTxDocs,
    categoryDocs,
    obligations,
    loansOverview,
    recentTxPage,
    settings,
  ] = await dbAll([
    () => checkDatabaseHealth(),
    () =>
      AccountModel.find({ userId: userObjId, isArchived: false })
        .sort({ isDefault: -1, createdAt: 1 })
        .lean(),
    () =>
      TransactionModel.find({
        userId: userObjId,
        date: { $gte: sixMonthStart, $lte: monthEnd },
        isReversed: false,
      })
        .select(
          'type amountPaise date accountId toAccountId categoryId principalComponentPaise interestComponentPaise isReversed',
        )
        .lean(),
    () => CategoryModel.find({ userId: userObjId }).select('name color').lean(),
    () => listObligations(userId),
    () => listLoansWithOverview(userId, now),
    () => listTransactions(userId, { limit: 8, page: 1 }),
    () => UserSettingsModel.findOne({ userId: userObjId }).select('monthlyBudgetPaise').lean(),
  ]);

  const accounts = accountDocs.map((a) => serializeAccount(a));
  const totalAvailableBalancePaise = calculateTotalCashBalance(accounts);

  // Build 6-month trend and filter current-month slice from the same DB query
  const trendMap = new Map<string, { label: string; incomePaise: number; expensePaise: number }>();
  for (const mk of recentMonths) {
    trendMap.set(mk.key, { label: mk.label, incomePaise: 0, expensePaise: 0 });
  }

  const monthTxDocs: typeof sixMonthTxDocs = [];
  const monthStartMs = monthStart.getTime();
  const monthEndMs = monthEnd.getTime();

  for (const tx of sixMonthTxDocs) {
    const tMs = tx.date.getTime();
    if (tMs >= monthStartMs && tMs <= monthEndMs) {
      monthTxDocs.push(tx);
    }

    const bucket = trendMap.get(toYearMonthIST(tx.date, DEFAULT_TIMEZONE));
    if (!bucket) continue;
    if (tx.type === 'income') {
      bucket.incomePaise = addPaise(bucket.incomePaise, tx.amountPaise);
    } else if (tx.type === 'expense') {
      bucket.expensePaise = addPaise(bucket.expensePaise, tx.amountPaise);
    } else if (
      tx.type === 'emi_payment' &&
      typeof tx.interestComponentPaise === 'number' &&
      tx.interestComponentPaise > 0
    ) {
      bucket.expensePaise = addPaise(bucket.expensePaise, tx.interestComponentPaise);
    }
  }

  const ledgerMonthTxs = monthTxDocs.map((t) => ({
    type: t.type,
    amountPaise: t.amountPaise,
    accountId: t.accountId.toString(),
    toAccountId: t.toAccountId?.toString() ?? null,
    principalComponentPaise: t.principalComponentPaise ?? null,
    interestComponentPaise: t.interestComponentPaise ?? null,
    isReversed: t.isReversed,
  }));

  const currentMonthIncomePaise = calculateIncomeTotal(ledgerMonthTxs);
  const currentMonthExpensePaise = calculateExpenseTotal(ledgerMonthTxs);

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

  // Category breakdown for current-month expenses
  const catMap = new Map(
    categoryDocs.map((c) => [c._id.toString(), { name: c.name, color: c.color }]),
  );
  const spendByCat = new Map<string, { categoryName: string; color: string; totalPaise: number }>();

  for (const tx of monthTxDocs) {
    if (tx.isReversed) continue;
    const interest =
      tx.type === 'emi_payment' && typeof tx.interestComponentPaise === 'number'
        ? tx.interestComponentPaise
        : 0;
    if (tx.type !== 'expense' && interest <= 0) continue;
    const amount = tx.type === 'expense' ? tx.amountPaise : interest;
    const cid = interest > 0 ? 'loan-interest' : (tx.categoryId?.toString() ?? 'uncategorized');
    const meta =
      interest > 0
        ? { name: 'Loan interest', color: '#c78062' }
        : (catMap.get(cid) ?? { name: 'Uncategorized', color: '#698b9c' });
    const existing = spendByCat.get(cid);
    spendByCat.set(cid, {
      categoryName: meta.name,
      color: meta.color,
      totalPaise: addPaise(existing?.totalPaise ?? 0, amount),
    });
  }

  const monthlySpendingByCategory = Array.from(spendByCat.entries())
    .map(([categoryId, data]) => ({ categoryId, ...data }))
    .sort((a, b) => b.totalPaise - a.totalPaise);

  const monthlyTrend = Array.from(trendMap.entries()).map(([monthKey, data]) => ({
    monthKey,
    ...data,
  }));

  const overdueObligations = obligations.filter((o) => o.status === 'overdue');

  return {
    totalAvailableBalancePaise,
    currentMonthIncomePaise,
    currentMonthExpensePaise,
    monthlyBudgetPaise: settings?.monthlyBudgetPaise ?? null,
    totalMoneyLentPaise: obTotals.totalLentPaise,
    totalMoneyBorrowedPaise: obTotals.totalBorrowedPaise,
    outstandingReceivablesPaise: obTotals.outstandingReceivablesPaise,
    outstandingPayablesPaise: obTotals.outstandingPayablesPaise,
    activeLoanCount: loansOverview.summary.activeLoanCount,
    monthlyEmiObligationPaise: loansOverview.summary.monthlyEmiObligationPaise,
    totalKnownLoanOutstandingPaise: loansOverview.summary.totalKnownOutstandingPaise,
    hasUnknownLoanPrincipal: loansOverview.summary.hasUnknownPrincipal,
    upcomingEmis: loansOverview.upcomingEmis.slice(0, 12),
    overdueEmis: loansOverview.overdueEmis,
    overdueObligations,
    upcomingObligations: obligations
      .filter(
        (o) => o.remainingAmountPaise > 0 && o.status !== 'overdue' && o.expectedRepaymentDate,
      )
      .sort((a, b) => a.expectedRepaymentDate!.localeCompare(b.expectedRepaymentDate!)),
    generatedAt: now.toISOString(),
    recentTransactions: recentTxPage.items,
    accounts,
    monthlySpendingByCategory,
    monthlyTrend,
    systemStatus: {
      databaseConnected: dbConnected,
      sessionActive: true,
      timezone: DEFAULT_TIMEZONE,
      monthLabel: format(toZonedDate(monthStart, DEFAULT_TIMEZONE), 'MMMM yyyy'),
    },
  };
}
