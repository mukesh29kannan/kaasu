import { describe, it, expect } from 'vitest';
import {
  applyRepaymentCalculation,
  calculateAccountBalance,
  calculateCreditCardSummary,
  calculateExpenseTotal,
  calculateIncomeTotal,
  calculateObligationTotals,
  calculatePersonObligationTotals,
  calculateTotalCashBalance,
  computeObligationStatus,
  getCreditCardAvailableLimitPaise,
  getCreditCardOutstandingPaise,
  getCreditCardUtilizationPercent,
  type LedgerTransactionLike,
  type ObligationLike,
} from '@/lib/money/accounting';

describe('KAASU Accounting Semantics Engine', () => {
  it('Scenario A: Lending reduces cash, increases receivables, leaves expenses unchanged', () => {
    const opening = 50_000_00; // ₹50,000
    const txs: LedgerTransactionLike[] = [
      { type: 'money_lent', amountPaise: 10_000_00, accountId: 'acc1' },
    ];
    const obligations: ObligationLike[] = [
      {
        id: 'ob1',
        personId: 'p1',
        direction: 'lent',
        originalAmountPaise: 10_000_00,
        repaidAmountPaise: 0,
        remainingAmountPaise: 10_000_00,
        status: 'active',
      },
    ];

    expect(calculateAccountBalance(opening, txs, 'acc1')).toBe(40_000_00);
    expect(calculateExpenseTotal(txs)).toBe(0);
    expect(calculateIncomeTotal(txs)).toBe(0);
    expect(calculateObligationTotals(obligations).outstandingReceivablesPaise).toBe(10_000_00);
  });

  it('Scenario B: Partial repayment received increases cash, reduces receivables, leaves income unchanged', () => {
    const opening = 50_000_00;
    const txs: LedgerTransactionLike[] = [
      { type: 'money_lent', amountPaise: 10_000_00, accountId: 'acc1' },
      { type: 'repayment_received', amountPaise: 3_000_00, accountId: 'acc1' },
    ];

    const rep = applyRepaymentCalculation(10_000_00, 0, 3_000_00);
    expect(rep.newRepaidPaise).toBe(3_000_00);
    expect(rep.newRemainingPaise).toBe(7_000_00);
    expect(rep.newStatus).toBe('partially_repaid');

    expect(calculateAccountBalance(opening, txs, 'acc1')).toBe(43_000_00);
    expect(calculateIncomeTotal(txs)).toBe(0);
    expect(calculateExpenseTotal(txs)).toBe(0);
  });

  it('Scenario C: Borrowing increases cash and payables, leaves income unchanged', () => {
    const opening = 10_000_00;
    const txs: LedgerTransactionLike[] = [
      { type: 'money_borrowed', amountPaise: 20_000_00, accountId: 'acc1' },
    ];
    const obligations: ObligationLike[] = [
      {
        id: 'ob2',
        personId: 'p2',
        direction: 'borrowed',
        originalAmountPaise: 20_000_00,
        repaidAmountPaise: 0,
        remainingAmountPaise: 20_000_00,
        status: 'active',
      },
    ];

    expect(calculateAccountBalance(opening, txs, 'acc1')).toBe(30_000_00);
    expect(calculateIncomeTotal(txs)).toBe(0);
    expect(calculateObligationTotals(obligations).outstandingPayablesPaise).toBe(20_000_00);
  });

  it('Scenario D: Partial borrowing repayment reduces cash and payables, leaves expenses unchanged', () => {
    const opening = 10_000_00;
    const txs: LedgerTransactionLike[] = [
      { type: 'money_borrowed', amountPaise: 20_000_00, accountId: 'acc1' },
      { type: 'repayment_paid', amountPaise: 5_000_00, accountId: 'acc1' },
    ];
    const rep = applyRepaymentCalculation(20_000_00, 0, 5_000_00);
    expect(rep.newRemainingPaise).toBe(15_000_00);
    expect(calculateAccountBalance(opening, txs, 'acc1')).toBe(25_000_00);
    expect(calculateExpenseTotal(txs)).toBe(0);
  });

  it('Scenario E: Independent person balances are NEVER auto-offset', () => {
    const obligations: ObligationLike[] = [
      {
        id: 'ob-lent',
        personId: 'person-a',
        direction: 'lent',
        originalAmountPaise: 10_000_00,
        repaidAmountPaise: 0,
        remainingAmountPaise: 10_000_00,
        status: 'active',
      },
      {
        id: 'ob-borrowed',
        personId: 'person-a',
        direction: 'borrowed',
        originalAmountPaise: 4_000_00,
        repaidAmountPaise: 0,
        remainingAmountPaise: 4_000_00,
        status: 'active',
      },
    ];

    const summary = calculatePersonObligationTotals('person-a', obligations);
    expect(summary.outstandingReceivablesPaise).toBe(10_000_00);
    expect(summary.outstandingPayablesPaise).toBe(4_000_00);
  });

  it('handles transfers without affecting income or expense totals', () => {
    const txs: LedgerTransactionLike[] = [
      { type: 'transfer', amountPaise: 5_000_00, accountId: 'bank', toAccountId: 'upi' },
    ];
    expect(calculateAccountBalance(20_000_00, txs, 'bank')).toBe(15_000_00);
    expect(calculateAccountBalance(1_000_00, txs, 'upi')).toBe(6_000_00);
    expect(calculateIncomeTotal(txs)).toBe(0);
    expect(calculateExpenseTotal(txs)).toBe(0);
  });

  it('only counts known EMI interest as expense, never fabricating expense when breakdown is unknown', () => {
    const txs: LedgerTransactionLike[] = [
      {
        type: 'emi_payment',
        amountPaise: 15_000_00,
        accountId: 'bank',
        principalComponentPaise: 11_000_00,
        interestComponentPaise: 4_000_00,
      },
      {
        type: 'emi_payment',
        amountPaise: 10_000_00,
        accountId: 'bank',
        principalComponentPaise: null,
        interestComponentPaise: null,
      },
    ];

    expect(calculateAccountBalance(50_000_00, txs, 'bank')).toBe(25_000_00);
    // Only the known ₹4,000 interest counts as expense; the unknown ₹10,000 EMI does NOT!
    expect(calculateExpenseTotal(txs)).toBe(4_000_00);
  });

  it('prevents overpayment beyond remaining balance and detects overdue status', () => {
    expect(() => applyRepaymentCalculation(10_000_00, 7_000_00, 3_000_01)).toThrow(
      /exceeds remaining/,
    );
    const pastDue = new Date('2025-01-01T00:00:00Z');
    const now = new Date('2026-12-17T10:00:00Z');
    expect(computeObligationStatus(10_000_00, 0, pastDue, now)).toBe('overdue');
    expect(computeObligationStatus(10_000_00, 10_000_00, pastDue, now)).toBe('settled');
  });

  it('tracks credit card spend, bill payment transfers, and utilization without double-counting expenses', () => {
    const txs: LedgerTransactionLike[] = [
      { type: 'expense', amountPaise: 12_500_00, accountId: 'cc1' },
      { type: 'transfer', amountPaise: 5_000_00, accountId: 'bank1', toAccountId: 'cc1' },
    ];
    const bankBalance = calculateAccountBalance(50_000_00, txs, 'bank1');
    const cardBalance = calculateAccountBalance(0, txs, 'cc1');

    expect(bankBalance).toBe(45_000_00);
    expect(cardBalance).toBe(-7_500_00);
    expect(getCreditCardOutstandingPaise(cardBalance)).toBe(7_500_00);
    expect(getCreditCardAvailableLimitPaise(100_000_00, cardBalance)).toBe(92_500_00);
    expect(getCreditCardUtilizationPercent(100_000_00, cardBalance)).toBe(8);
    expect(calculateExpenseTotal(txs)).toBe(12_500_00);

    // Liquid cash excludes credit card debt; card summary aggregates card dues independently
    const accounts = [
      {
        id: 'bank1',
        type: 'bank' as const,
        openingBalancePaise: 50_000_00,
        currentBalancePaise: bankBalance,
      },
      {
        id: 'cc1',
        type: 'credit_card' as const,
        openingBalancePaise: 0,
        currentBalancePaise: cardBalance,
        creditLimitPaise: 100_000_00,
      },
    ];
    expect(calculateTotalCashBalance(accounts)).toBe(45_000_00);
    const summary = calculateCreditCardSummary(accounts);
    expect(summary.activeCardCount).toBe(1);
    expect(summary.totalOutstandingPaise).toBe(7_500_00);
    expect(summary.totalAvailableLimitPaise).toBe(92_500_00);
    expect(summary.utilizationPercent).toBe(8);
  });
  it('excludes investments and archived accounts from liquid cash, and leaves unknown card limits unknown', () => {
    const accounts = [
      { id: 'bank', type: 'bank' as const, openingBalancePaise: 0, currentBalancePaise: 100000 },
      {
        id: 'investment',
        type: 'investment' as const,
        openingBalancePaise: 0,
        currentBalancePaise: 900000,
      },
      {
        id: 'old',
        type: 'cash' as const,
        openingBalancePaise: 0,
        currentBalancePaise: 50000,
        isArchived: true,
      },
      {
        id: 'card-known',
        type: 'credit_card' as const,
        openingBalancePaise: 0,
        currentBalancePaise: -10000,
        creditLimitPaise: 100000,
      },
      {
        id: 'card-unknown',
        type: 'credit_card' as const,
        openingBalancePaise: 0,
        currentBalancePaise: -20000,
      },
    ];
    expect(calculateTotalCashBalance(accounts)).toBe(100000);
    expect(calculateCreditCardSummary(accounts)).toMatchObject({
      totalOutstandingPaise: 30000,
      totalAvailableLimitPaise: null,
      utilizationPercent: null,
    });
  });
  it('sums each card available credit without offsetting one over-limit card against another', () => {
    const cards = [
      {
        id: 'over',
        type: 'credit_card' as const,
        openingBalancePaise: 0,
        currentBalancePaise: -150000,
        creditLimitPaise: 100000,
      },
      {
        id: 'open',
        type: 'credit_card' as const,
        openingBalancePaise: 0,
        currentBalancePaise: -10000,
        creditLimitPaise: 100000,
      },
    ];
    expect(calculateCreditCardSummary(cards).totalAvailableLimitPaise).toBe(90000);
  });
});
