import type {
  AccountType,
  ObligationDirection,
  ObligationStatus,
  TransactionType,
} from '@/types/finance';
import {
  addPaise,
  assertNonNegativePaise,
  assertPositivePaise,
  assertSafePaise,
  subtractPaise,
  sumPaise,
} from './paise';
import { getDayBoundsInTz, toZonedDate } from '@/lib/utils/date';

export interface LedgerTransactionLike {
  type: TransactionType;
  amountPaise: number;
  accountId: string;
  toAccountId?: string | null;
  principalComponentPaise?: number | null;
  interestComponentPaise?: number | null;
  isReversed?: boolean;
  /** For adjustments, amountPaise may be signed (+ or -). For all other types it is positive. */
}

export interface AccountLike {
  id: string;
  type?: AccountType;
  openingBalancePaise: number;
  currentBalancePaise: number;
  creditLimitPaise?: number | null;
  isArchived?: boolean;
}

export interface ObligationLike {
  id: string;
  personId: string;
  direction: ObligationDirection;
  originalAmountPaise: number;
  repaidAmountPaise: number;
  remainingAmountPaise: number;
  expectedRepaymentDate?: Date | string | null;
  status: ObligationStatus;
}

/**
 * Returns the exact cash impact (in paise) of a single transaction on a specific account.
 *
 * Accounting Rules:
 * - income:             +amount on accountId
 * - expense:            -amount on accountId
 * - money_lent:         -amount on accountId
 * - money_borrowed:     +amount on accountId
 * - repayment_received: +amount on accountId
 * - repayment_paid:     -amount on accountId
 * - emi_payment:        -amount on accountId
 * - transfer:           -amount on accountId, +amount on toAccountId
 * - adjustment:         +amountPaise (signed) on accountId
 */
export function getTransactionAccountDelta(
  tx: LedgerTransactionLike,
  targetAccountId: string,
): number {
  if (tx.isReversed) {
    return 0;
  }

  const amount =
    tx.type === 'adjustment'
      ? assertSafePaise(tx.amountPaise, 'Adjustment amount')
      : assertPositivePaise(tx.amountPaise, 'Transaction amount');

  if (tx.type === 'transfer') {
    let delta = 0;
    if (tx.accountId === targetAccountId) {
      delta = subtractPaise(delta, amount);
    }
    if (tx.toAccountId && tx.toAccountId === targetAccountId) {
      delta = addPaise(delta, amount);
    }
    return delta;
  }

  if (tx.accountId !== targetAccountId) {
    return 0;
  }

  switch (tx.type) {
    case 'income':
    case 'money_borrowed':
    case 'repayment_received':
      return amount;
    case 'expense':
    case 'money_lent':
    case 'repayment_paid':
    case 'emi_payment':
      return -amount;
    case 'adjustment':
      return amount;
  }
}

/**
 * Returns the cash delta on the primary account (used when updating Account.currentBalancePaise).
 */
export function getPrimaryAccountCashDelta(
  tx: Pick<LedgerTransactionLike, 'type' | 'amountPaise'>,
): number {
  const amount =
    tx.type === 'adjustment'
      ? assertSafePaise(tx.amountPaise, 'Adjustment amount')
      : assertPositivePaise(tx.amountPaise, 'Transaction amount');

  switch (tx.type) {
    case 'income':
    case 'money_borrowed':
    case 'repayment_received':
      return amount;
    case 'expense':
    case 'money_lent':
    case 'repayment_paid':
    case 'emi_payment':
    case 'transfer':
      return -amount;
    case 'adjustment':
      return amount;
  }
}

/**
 * Calculates an account's cash balance from opening balance + ledger transactions.
 */
export function calculateAccountBalance(
  openingBalancePaise: number,
  transactions: readonly LedgerTransactionLike[],
  accountId: string,
): number {
  let balance = assertSafePaise(openingBalancePaise, 'Opening balance');
  for (const tx of transactions) {
    balance = addPaise(balance, getTransactionAccountDelta(tx, accountId));
  }
  return balance;
}

/**
 * Total available liquid cash balance across all non-archived, non-credit-card accounts.
 * Credit card debt is tracked separately so swiping a card does not falsely shrink bank cash
 * before the card bill is actually paid.
 */
export function calculateTotalCashBalance(accounts: readonly AccountLike[]): number {
  return sumPaise(
    accounts
      .filter((acc) => !acc.isArchived && acc.type !== 'credit_card' && acc.type !== 'investment')
      .map((acc) => assertSafePaise(acc.currentBalancePaise, 'Account balance')),
  );
}

/**
 * Returns the current outstanding ledger balance on a credit card (positive integer paise).
 * Spending on a credit card drives currentBalancePaise negative; paying the bill drives it back toward 0.
 */
export function getCreditCardOutstandingPaise(currentBalancePaise: number): number {
  const safe = assertSafePaise(currentBalancePaise, 'Credit card balance');
  return safe < 0 ? -safe : 0;
}

/**
 * Returns the remaining available credit limit on a credit card, or null if no limit is configured.
 */
export function getCreditCardAvailableLimitPaise(
  creditLimitPaise: number | null | undefined,
  currentBalancePaise: number,
): number | null {
  if (creditLimitPaise === null || creditLimitPaise === undefined) return null;
  const limit = assertNonNegativePaise(creditLimitPaise, 'Credit limit');
  const safeBal = assertSafePaise(currentBalancePaise, 'Credit card balance');
  return Math.max(0, addPaise(limit, safeBal));
}

/**
 * Returns credit utilization percentage (0..100+), or null if no positive credit limit is set.
 */
export function getCreditCardUtilizationPercent(
  creditLimitPaise: number | null | undefined,
  currentBalancePaise: number,
): number | null {
  if (creditLimitPaise === null || creditLimitPaise === undefined || creditLimitPaise <= 0) {
    return null;
  }
  const due = getCreditCardOutstandingPaise(currentBalancePaise);
  return Math.round((due / creditLimitPaise) * 100);
}

export interface CreditCardSummary {
  activeCardCount: number;
  totalOutstandingPaise: number;
  totalCreditLimitPaise: number;
  totalAvailableLimitPaise: number | null;
  utilizationPercent: number | null;
}

/**
 * Aggregates active credit card dues, limits, and overall utilization in integer paise.
 */
export function calculateCreditCardSummary(accounts: readonly AccountLike[]): CreditCardSummary {
  const cards = accounts.filter((acc) => !acc.isArchived && acc.type === 'credit_card');
  let totalOutstandingPaise = 0;
  let totalCreditLimitPaise = 0;
  let totalAvailableLimitPaise = 0;
  let allLimitsKnown = cards.length > 0;

  for (const card of cards) {
    totalOutstandingPaise = addPaise(
      totalOutstandingPaise,
      getCreditCardOutstandingPaise(card.currentBalancePaise),
    );
    if (typeof card.creditLimitPaise === 'number' && card.creditLimitPaise > 0) {
      totalCreditLimitPaise = addPaise(totalCreditLimitPaise, card.creditLimitPaise);
      totalAvailableLimitPaise = addPaise(
        totalAvailableLimitPaise,
        getCreditCardAvailableLimitPaise(card.creditLimitPaise, card.currentBalancePaise) ?? 0,
      );
    } else {
      allLimitsKnown = false;
    }
  }

  return {
    activeCardCount: cards.length,
    totalOutstandingPaise,
    totalCreditLimitPaise,
    totalAvailableLimitPaise: allLimitsKnown ? totalAvailableLimitPaise : null,
    utilizationPercent:
      allLimitsKnown && totalCreditLimitPaise > 0
        ? Math.round((totalOutstandingPaise / totalCreditLimitPaise) * 100)
        : null,
  };
}

/**
 * Computes the next upcoming payment due date (and days remaining) for a card's monthly dueDay (1..31) in IST.
 */
export function getNextCardDueInfo(
  dueDay: number | null | undefined,
  now: Date = new Date(),
): { dueDate: Date; daysUntilDue: number } | null {
  if (!dueDay || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return null;
  const zoned = toZonedDate(now);
  const year = zoned.getFullYear();
  const month = zoned.getMonth();
  const todayDay = zoned.getDate();

  const clampDay = (y: number, m: number, d: number) =>
    Math.min(d, new Date(y, m + 1, 0).getDate());

  const thisMonthDay = clampDay(year, month, dueDay);
  let targetYear = year;
  let targetMonth = month;
  let targetDay = thisMonthDay;

  if (thisMonthDay < todayDay) {
    targetMonth = month + 1;
    if (targetMonth > 11) {
      targetMonth = 0;
      targetYear += 1;
    }
    targetDay = clampDay(targetYear, targetMonth, dueDay);
  }

  const startOfToday = new Date(year, month, todayDay);
  const dueDate = new Date(targetYear, targetMonth, targetDay);
  const daysUntilDue = Math.round((dueDate.getTime() - startOfToday.getTime()) / 86_400_000);
  return { dueDate, daysUntilDue };
}

/**
 * Calculates recognized Income from transactions.
 *
 * Strict rule: ONLY `income` transactions count as income.
 * Money borrowed, repayments received, transfers, and adjustments NEVER inflate income.
 */
export function calculateIncomeTotal(transactions: readonly LedgerTransactionLike[]): number {
  let total = 0;
  for (const tx of transactions) {
    if (tx.isReversed) continue;
    if (tx.type === 'income') {
      total = addPaise(total, assertPositivePaise(tx.amountPaise, 'Income amount'));
    }
  }
  return total;
}

/**
 * Calculates recognized Expenses from transactions.
 *
 * Strict rules:
 * - `expense` transactions add their full amount.
 * - `emi_payment` transactions ONLY add `interestComponentPaise` when explicitly known.
 *   If interest breakdown is unavailable, the EMI is NOT falsely counted as an expense.
 * - `money_lent`, `repayment_paid`, `transfer`, and `adjustment` NEVER count as expenses.
 */
export function calculateExpenseTotal(transactions: readonly LedgerTransactionLike[]): number {
  let total = 0;
  for (const tx of transactions) {
    if (tx.isReversed) continue;
    if (tx.type === 'expense') {
      total = addPaise(total, assertPositivePaise(tx.amountPaise, 'Expense amount'));
    } else if (
      tx.type === 'emi_payment' &&
      typeof tx.interestComponentPaise === 'number' &&
      tx.interestComponentPaise > 0
    ) {
      total = addPaise(
        total,
        assertNonNegativePaise(tx.interestComponentPaise, 'EMI interest component'),
      );
    }
  }
  return total;
}

/**
 * Calculates total EMI cash outflows (separate from expenses).
 */
export function calculateEmiCashOutflowTotal(
  transactions: readonly LedgerTransactionLike[],
): number {
  let total = 0;
  for (const tx of transactions) {
    if (tx.isReversed) continue;
    if (tx.type === 'emi_payment') {
      total = addPaise(total, assertPositivePaise(tx.amountPaise, 'EMI payment amount'));
    }
  }
  return total;
}

export interface ObligationTotals {
  totalLentPaise: number;
  totalBorrowedPaise: number;
  outstandingReceivablesPaise: number;
  outstandingPayablesPaise: number;
  activeLendingCount: number;
  activeBorrowingCount: number;
}

/**
 * Calculates separate lending/borrowing totals and outstanding receivables/payables.
 * NEVER offsets receivables against payables.
 */
export function calculateObligationTotals(
  obligations: readonly ObligationLike[],
): ObligationTotals {
  let totalLentPaise = 0;
  let totalBorrowedPaise = 0;
  let outstandingReceivablesPaise = 0;
  let outstandingPayablesPaise = 0;
  let activeLendingCount = 0;
  let activeBorrowingCount = 0;

  for (const ob of obligations) {
    const orig = assertPositivePaise(ob.originalAmountPaise, 'Original obligation amount');
    const rem = assertNonNegativePaise(ob.remainingAmountPaise, 'Remaining obligation amount');

    if (ob.direction === 'lent') {
      totalLentPaise = addPaise(totalLentPaise, orig);
      outstandingReceivablesPaise = addPaise(outstandingReceivablesPaise, rem);
      if (rem > 0) activeLendingCount += 1;
    } else {
      totalBorrowedPaise = addPaise(totalBorrowedPaise, orig);
      outstandingPayablesPaise = addPaise(outstandingPayablesPaise, rem);
      if (rem > 0) activeBorrowingCount += 1;
    }
  }

  return {
    totalLentPaise,
    totalBorrowedPaise,
    outstandingReceivablesPaise,
    outstandingPayablesPaise,
    activeLendingCount,
    activeBorrowingCount,
  };
}

/**
 * Calculates independent lending and borrowing metrics for a single person.
 * Receivables and payables are ALWAYS kept separate (never auto-offset).
 */
export function calculatePersonObligationTotals(
  personId: string,
  obligations: readonly ObligationLike[],
): ObligationTotals {
  return calculateObligationTotals(obligations.filter((o) => o.personId === personId));
}

/**
 * Computes the accurate status of a lending/borrowing obligation.
 */
export function computeObligationStatus(
  originalAmountPaise: number,
  repaidAmountPaise: number,
  expectedRepaymentDate?: Date | string | null,
  now: Date = new Date(),
): ObligationStatus {
  assertPositivePaise(originalAmountPaise, 'Original amount');
  assertNonNegativePaise(repaidAmountPaise, 'Repaid amount');

  if (repaidAmountPaise >= originalAmountPaise) {
    return 'settled';
  }

  if (expectedRepaymentDate) {
    const { start: todayStart } = getDayBoundsInTz(now);
    const due = new Date(expectedRepaymentDate);
    if (due.getTime() < todayStart.getTime()) {
      return 'overdue';
    }
  }

  if (repaidAmountPaise > 0) {
    return 'partially_repaid';
  }

  return 'active';
}

/**
 * Validates and computes new repaid & remaining balances for a repayment.
 * Throws if repayment exceeds outstanding balance.
 */
export function applyRepaymentCalculation(
  originalAmountPaise: number,
  currentRepaidPaise: number,
  repaymentAmountPaise: number,
  expectedRepaymentDate?: Date | string | null,
  now: Date = new Date(),
): {
  newRepaidPaise: number;
  newRemainingPaise: number;
  newStatus: ObligationStatus;
} {
  assertPositivePaise(originalAmountPaise, 'Original amount');
  assertNonNegativePaise(currentRepaidPaise, 'Current repaid amount');
  assertPositivePaise(repaymentAmountPaise, 'Repayment amount');

  const currentRemaining = subtractPaise(originalAmountPaise, currentRepaidPaise);
  if (currentRemaining <= 0) {
    throw new Error('This record is already fully settled');
  }
  if (repaymentAmountPaise > currentRemaining) {
    throw new Error('Repayment amount exceeds remaining outstanding balance');
  }

  const newRepaidPaise = addPaise(currentRepaidPaise, repaymentAmountPaise);
  const newRemainingPaise = subtractPaise(originalAmountPaise, newRepaidPaise);
  const newStatus = computeObligationStatus(
    originalAmountPaise,
    newRepaidPaise,
    expectedRepaymentDate,
    now,
  );

  return {
    newRepaidPaise,
    newRemainingPaise,
    newStatus,
  };
}
