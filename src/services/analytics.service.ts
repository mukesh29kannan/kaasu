import { dbAll } from '@/lib/db/mongoose';
import mongoose from 'mongoose';
import { AccountModel } from '@/models/Account';
import { TransactionModel } from '@/models/Transaction';
import { CategoryModel } from '@/models/Category';
import { connectDB } from '@/lib/db/mongoose';
import { AppError } from '@/lib/db/errors';
import { addPaise } from '@/lib/money/paise';
import {
  calculateExpenseTotal,
  calculateIncomeTotal,
  calculateObligationTotals,
  calculateTotalCashBalance,
} from '@/lib/money/accounting';
import {
  DEFAULT_TIMEZONE,
  getDayBoundsInTz,
  getMonthBoundsInTz,
  getRecentMonthKeys,
  getRangeMonthKeys,
  parseDateInputIST,
  toISODateIST,
  toYearMonthIST,
  toZonedDate,
} from '@/lib/utils/date';
import { serializeAccount } from './account.service';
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
  monthOverMonth: {
    currentMonthLabel: string;
    previousMonthLabel: string;
    /** Current and prior calendar month compared through equivalent elapsed days. */
    comparisonThroughDay?: number;
    previousComparisonThroughDay?: number;
    currentExpensePaise: number;
    previousExpensePaise: number;
    expenseDeltaPaise: number;
    expenseDeltaPercent: number | null;
    currentIncomePaise: number;
    previousIncomePaise: number;
    incomeDeltaPaise: number;
    incomeDeltaPercent: number | null;
    currentNetPaise: number;
    previousNetPaise: number;
    topCategorySpike: {
      categoryId: string;
      categoryName: string;
      currentPaise: number;
      previousPaise: number;
      deltaPaise: number;
      deltaPercent: number | null;
    } | null;
  };
  weeklyReview?: {
    startDate: string;
    endDate: string;
    incomePaise: number;
    expensePaise: number;
    entryCount: number;
  };
  cashCommitments?: {
    cashPaise: number;
    cardStatementsPaise: number;
    installmentsPaise: number;
    personalRepaymentsPaise: number;
    cardsToVerify: number;
    afterRecordedPaise: number;
  };
  cashflowForecast: {
    monthLabel: string;
    daysElapsed: number;
    daysInMonth: number;
    daysRemaining: number;
    currentLiquidBalancePaise: number;
    spentSoFarPaise: number;
    averageDailySpendPaise: number;
    projectedRemainingSpendPaise: number;
    projectedMonthExpensePaise: number;
    upcomingEmisThisMonthPaise: number;
    cardBillDuePaise: number;
    projectedMonthEndBalancePaise: number;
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

  const defaultMonths = getRecentMonthKeys(months, now, DEFAULT_TIMEZONE);
  const firstMonth = defaultMonths[0]!;
  const lastMonth = defaultMonths[defaultMonths.length - 1]!;

  const rangeStart = options.startDate
    ? getDayBoundsInTz(parseDateInputIST(options.startDate)).start
    : getMonthBoundsInTz(firstMonth.year, firstMonth.month, DEFAULT_TIMEZONE).start;
  const rangeEnd = options.endDate
    ? getDayBoundsInTz(parseDateInputIST(options.endDate)).end
    : getMonthBoundsInTz(lastMonth.year, lastMonth.month, DEFAULT_TIMEZONE).end;

  let monthKeys: ReturnType<typeof getRangeMonthKeys>;
  try {
    monthKeys = getRangeMonthKeys(rangeStart, rangeEnd, DEFAULT_TIMEZONE);
  } catch (error) {
    throw new AppError(error instanceof Error ? error.message : 'Invalid report range.');
  }

  const recentTwoMonths = getRecentMonthKeys(2, now, DEFAULT_TIMEZONE);
  const prevMonthMeta = recentTwoMonths[0]!;
  const currMonthMeta = recentTwoMonths[1]!;
  const prevMonthStart = getMonthBoundsInTz(
    prevMonthMeta.year,
    prevMonthMeta.month,
    DEFAULT_TIMEZONE,
  ).start;
  const currMonthBounds = getMonthBoundsInTz(
    currMonthMeta.year,
    currMonthMeta.month,
    DEFAULT_TIMEZONE,
  );

  const [allTxDocs, categoryDocs, accountDocs, obligations, loansOverview] = await dbAll([
    () =>
      TransactionModel.find({
        userId: userObjId,
        // Fetch only the selected period and the current comparison window, not every
        // intervening year when a user reviews an older date range.
        $or: [
          { date: { $gte: rangeStart, $lte: rangeEnd } },
          { date: { $gte: prevMonthStart, $lte: currMonthBounds.end } },
        ],
        isReversed: false,
      })
        .select(
          'type amountPaise date description accountId categoryId interestComponentPaise isReversed reversesTransactionId',
        )
        .sort({ date: 1 })
        .lean(),
    () => CategoryModel.find({ userId: userObjId }).select('name color kind').lean(),
    () => AccountModel.find({ userId: userObjId, isArchived: false }).lean(),
    () => listObligations(userId),
    () => listLoansWithOverview(userId, now),
  ]);

  const rangeStartMs = rangeStart.getTime();
  const rangeEndMs = rangeEnd.getTime();
  const txDocs = allTxDocs.filter((tx) => {
    const ms = tx.date.getTime();
    return ms >= rangeStartMs && ms <= rangeEndMs;
  });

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

  // --- Month-over-Month (current IST month vs previous IST month) ---
  const zonedNow = toZonedDate(now, DEFAULT_TIMEZONE);
  const daysInMonth = new Date(currMonthMeta.year, currMonthMeta.month, 0).getDate();
  const daysElapsed = Math.min(daysInMonth, Math.max(1, zonedNow.getDate()));
  const previousComparisonThroughDay = Math.min(
    daysElapsed,
    new Date(prevMonthMeta.year, prevMonthMeta.month, 0).getDate(),
  );
  let currMonthIncomePaise = 0;
  let currMonthExpensePaise = 0;
  let prevMonthIncomePaise = 0;
  let prevMonthExpensePaise = 0;
  const currMonthCatExp = new Map<string, { categoryName: string; totalPaise: number }>();
  const prevMonthCatExp = new Map<string, { categoryName: string; totalPaise: number }>();

  const recordMoMCat = (
    target: Map<string, { categoryName: string; totalPaise: number }>,
    cid: string,
    categoryName: string,
    amountPaise: number,
  ) => {
    const prev = target.get(cid);
    target.set(cid, {
      categoryName,
      totalPaise: addPaise(prev?.totalPaise ?? 0, amountPaise),
    });
  };

  for (const tx of allTxDocs) {
    const mk = toYearMonthIST(tx.date, DEFAULT_TIMEZONE);
    const isCurr = mk === currMonthMeta.key;
    const isPrev = mk === prevMonthMeta.key;
    if (!isCurr && !isPrev) continue;
    const day = toZonedDate(tx.date, DEFAULT_TIMEZONE).getDate();
    if (day > (isCurr ? daysElapsed : previousComparisonThroughDay)) continue;

    if (tx.type === 'income') {
      if (isCurr) currMonthIncomePaise = addPaise(currMonthIncomePaise, tx.amountPaise);
      else prevMonthIncomePaise = addPaise(prevMonthIncomePaise, tx.amountPaise);
    } else if (tx.type === 'expense') {
      const cid = tx.categoryId?.toString() ?? 'uncategorized';
      const cname = tx.categoryId ? (catMap.get(cid)?.name ?? 'Uncategorized') : 'Uncategorized';
      if (isCurr) {
        currMonthExpensePaise = addPaise(currMonthExpensePaise, tx.amountPaise);
        recordMoMCat(currMonthCatExp, cid, cname, tx.amountPaise);
      } else {
        prevMonthExpensePaise = addPaise(prevMonthExpensePaise, tx.amountPaise);
        recordMoMCat(prevMonthCatExp, cid, cname, tx.amountPaise);
      }
    } else if (
      tx.type === 'emi_payment' &&
      typeof tx.interestComponentPaise === 'number' &&
      tx.interestComponentPaise > 0
    ) {
      if (isCurr) {
        currMonthExpensePaise = addPaise(currMonthExpensePaise, tx.interestComponentPaise);
        recordMoMCat(currMonthCatExp, 'loan-interest', 'Loan interest', tx.interestComponentPaise);
      } else {
        prevMonthExpensePaise = addPaise(prevMonthExpensePaise, tx.interestComponentPaise);
        recordMoMCat(prevMonthCatExp, 'loan-interest', 'Loan interest', tx.interestComponentPaise);
      }
    }
  }

  let topCategorySpike: AnalyticsDTO['monthOverMonth']['topCategorySpike'] = null;
  for (const [cid, currEntry] of currMonthCatExp.entries()) {
    const prevPaise = prevMonthCatExp.get(cid)?.totalPaise ?? 0;
    const deltaPaise = currEntry.totalPaise - prevPaise;
    if (deltaPaise > 0 && (!topCategorySpike || deltaPaise > topCategorySpike.deltaPaise)) {
      topCategorySpike = {
        categoryId: cid,
        categoryName: currEntry.categoryName,
        currentPaise: currEntry.totalPaise,
        previousPaise: prevPaise,
        deltaPaise,
        deltaPercent: prevPaise > 0 ? Math.round((deltaPaise / prevPaise) * 1000) / 10 : null,
      };
    }
  }

  const expenseDeltaPaise = currMonthExpensePaise - prevMonthExpensePaise;
  const incomeDeltaPaise = currMonthIncomePaise - prevMonthIncomePaise;

  // --- Cashflow Forecast (projected end of current IST month) ---
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);

  const serializedAccounts = accountDocs.map((a) => serializeAccount(a));
  const currentLiquidBalancePaise = calculateTotalCashBalance(serializedAccounts);
  const endDate = toISODateIST(currMonthBounds.end, DEFAULT_TIMEZONE);
  const cards = serializedAccounts.filter((a) => !a.isArchived && a.type === 'credit_card');
  const cardBillDuePaise = cards
    .filter((a) => a.statement && a.statement.dueDate <= endDate)
    .reduce((sum, a) => addPaise(sum, a.statement!.remainingPaise), 0);
  const cardsToVerify = cards.filter(
    (a) => !a.statement || a.statement.balanceAtRecordingPaise !== a.currentBalancePaise,
  ).length;

  const seenEmiIds = new Set<string>();
  let upcomingEmisThisMonthPaise = 0;
  for (const emi of [...loansOverview.overdueEmis, ...loansOverview.upcomingEmis]) {
    if (seenEmiIds.has(emi.id)) continue;
    seenEmiIds.add(emi.id);
    if (new Date(emi.dueDate).getTime() <= currMonthBounds.end.getTime()) {
      upcomingEmisThisMonthPaise = addPaise(upcomingEmisThisMonthPaise, emi.remainingAmountPaise);
    }
  }

  const personalRepaymentsPaise = obligations
    .filter(
      (o) =>
        o.direction === 'borrowed' &&
        o.remainingAmountPaise > 0 &&
        o.expectedRepaymentDate &&
        toISODateIST(o.expectedRepaymentDate, DEFAULT_TIMEZONE) <= endDate,
    )
    .reduce((sum, o) => addPaise(sum, o.remainingAmountPaise), 0);
  const cashCommitments = {
    cashPaise: currentLiquidBalancePaise,
    cardStatementsPaise: cardBillDuePaise,
    installmentsPaise: upcomingEmisThisMonthPaise,
    personalRepaymentsPaise,
    cardsToVerify,
    afterRecordedPaise:
      currentLiquidBalancePaise -
      cardBillDuePaise -
      upcomingEmisThisMonthPaise -
      personalRepaymentsPaise,
  };
  const weekEnd = toISODateIST(now, DEFAULT_TIMEZONE);
  const weekStart = new Date(Date.parse(weekEnd + 'T00:00:00Z') - 6 * 86400000)
    .toISOString()
    .slice(0, 10);
  const weekEntries = allTxDocs.filter((tx) => {
    const day = toISODateIST(tx.date, DEFAULT_TIMEZONE);
    return day >= weekStart && day <= weekEnd && !tx.reversesTransactionId;
  });
  const weeklyReview = {
    startDate: weekStart,
    endDate: weekEnd,
    incomePaise: weekEntries
      .filter((tx) => tx.type === 'income')
      .reduce((sum, tx) => addPaise(sum, tx.amountPaise), 0),
    expensePaise: weekEntries.reduce(
      (sum, tx) =>
        addPaise(
          sum,
          tx.type === 'expense'
            ? tx.amountPaise
            : tx.type === 'emi_payment'
              ? (tx.interestComponentPaise ?? 0)
              : 0,
        ),
      0,
    ),
    entryCount: weekEntries.length,
  };
  const averageDailySpendPaise = Math.round(currMonthExpensePaise / daysElapsed);
  const projectedRemainingSpendPaise = averageDailySpendPaise * daysRemaining;
  const projectedMonthExpensePaise = addPaise(currMonthExpensePaise, projectedRemainingSpendPaise);
  const projectedMonthEndBalancePaise =
    currentLiquidBalancePaise -
    projectedRemainingSpendPaise -
    upcomingEmisThisMonthPaise -
    cardBillDuePaise;

  return {
    period: {
      months: monthKeys.length,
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
    monthOverMonth: {
      currentMonthLabel: currMonthMeta.label,
      previousMonthLabel: prevMonthMeta.label,
      comparisonThroughDay: daysElapsed,
      previousComparisonThroughDay,
      currentExpensePaise: currMonthExpensePaise,
      previousExpensePaise: prevMonthExpensePaise,
      expenseDeltaPaise,
      expenseDeltaPercent:
        prevMonthExpensePaise > 0
          ? Math.round((expenseDeltaPaise / prevMonthExpensePaise) * 1000) / 10
          : null,
      currentIncomePaise: currMonthIncomePaise,
      previousIncomePaise: prevMonthIncomePaise,
      incomeDeltaPaise,
      incomeDeltaPercent:
        prevMonthIncomePaise > 0
          ? Math.round((incomeDeltaPaise / prevMonthIncomePaise) * 1000) / 10
          : null,
      currentNetPaise: currMonthIncomePaise - currMonthExpensePaise,
      previousNetPaise: prevMonthIncomePaise - prevMonthExpensePaise,
      topCategorySpike,
    },
    weeklyReview,
    cashCommitments,
    cashflowForecast: {
      monthLabel: currMonthMeta.label,
      daysElapsed,
      daysInMonth,
      daysRemaining,
      currentLiquidBalancePaise,
      spentSoFarPaise: currMonthExpensePaise,
      averageDailySpendPaise,
      projectedRemainingSpendPaise,
      projectedMonthExpensePaise,
      upcomingEmisThisMonthPaise,
      cardBillDuePaise,
      projectedMonthEndBalancePaise,
    },
  };
}
