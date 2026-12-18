import { describe, it, expect } from 'vitest';
import {
  applyInstallmentPaymentCalculation,
  calculateReducingBalanceEmiPaise,
  computeInstallmentStatus,
  generateEmiSchedule,
} from '@/lib/money/loans';
import { sumPaise } from '@/lib/money/paise';

describe('KAASU Loan & EMI Engine', () => {
  it('calculates reducing-balance EMI schedule whose principal components sum to exact principal', () => {
    const principal = 1_00_000_00; // ₹1,00,000
    const emi = calculateReducingBalanceEmiPaise(principal, 12, 12);
    expect(emi).toBeGreaterThan(8_800_00);
    expect(emi).toBeLessThan(8_900_00);

    const schedule = generateEmiSchedule({
      principalPaise: principal,
      interestRatePercent: 12,
      interestType: 'reducing',
      tenureMonths: 12,
      firstEmiDate: new Date('2026-01-05T06:30:00Z'),
    });

    expect(schedule.canGenerateSchedule).toBe(true);
    expect(schedule.installments).toHaveLength(12);
    const totalPrincipal = sumPaise(
      schedule.installments.map((i) => i.principalComponentPaise ?? 0),
    );
    expect(totalPrincipal).toBe(principal);
    expect(schedule.assumptionNote).toContain('12% p.a.');
  });

  it('never fabricates principal/interest split when interest rate is unknown', () => {
    const schedule = generateEmiSchedule({
      principalPaise: 1_00_000_00,
      interestRatePercent: null,
      interestType: 'unknown',
      tenureMonths: 10,
      emiAmountPaise: 11_000_00,
      firstEmiDate: new Date('2026-01-05T06:30:00Z'),
    });

    expect(schedule.canGenerateSchedule).toBe(true);
    expect(schedule.installments).toHaveLength(10);
    for (const inst of schedule.installments) {
      expect(inst.principalComponentPaise).toBeNull();
      expect(inst.interestComponentPaise).toBeNull();
      expect(inst.scheduledAmountPaise).toBe(11_000_00);
    }
  });

  it('refuses to generate a schedule if required terms are missing', () => {
    const schedule = generateEmiSchedule({
      principalPaise: 50_000_00,
      interestType: 'unknown',
      tenureMonths: null,
      firstEmiDate: null,
    });
    expect(schedule.canGenerateSchedule).toBe(false);
    expect(schedule.installments).toHaveLength(0);
  });

  it('Scenario F: Passing due date marks unpaid EMI overdue, NEVER paid; supports partial payment & rejects overpayment', () => {
    const dueDate = new Date('2026-12-01T06:30:00Z');
    const now = new Date('2026-12-17T06:30:00Z');

    // Unpaid past due date -> overdue, NOT paid!
    expect(computeInstallmentStatus(10_000_00, 0, dueDate, now)).toBe('overdue');

    // Partial payment on overdue installment -> still overdue until full or future partially_paid
    const partial = applyInstallmentPaymentCalculation(
      10_000_00,
      0,
      4_000_00,
      new Date('2026-12-25T06:30:00Z'),
      now,
    );
    expect(partial.newPaidPaise).toBe(4_000_00);
    expect(partial.newRemainingPaise).toBe(6_000_00);
    expect(partial.newStatus).toBe('partially_paid');

    // Final payment settles to paid
    const finalPay = applyInstallmentPaymentCalculation(
      10_000_00,
      4_000_00,
      6_000_00,
      dueDate,
      now,
    );
    expect(finalPay.newRemainingPaise).toBe(0);
    expect(finalPay.newStatus).toBe('paid');

    // Duplicate / excess payment rejected
    expect(() =>
      applyInstallmentPaymentCalculation(10_000_00, 10_000_00, 100, dueDate, now),
    ).toThrow(/already fully paid/);
  });
});
