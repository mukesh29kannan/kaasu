import { addMonths } from 'date-fns';
import type { InstallmentStatus, InterestType } from '@/types/finance';
import { addPaise, assertNonNegativePaise, assertPositivePaise, subtractPaise } from './paise';
import { getDayBoundsInTz, toZonedDate } from '@/lib/utils/date';

export interface GeneratedInstallment {
  installmentNumber: number;
  dueDate: Date;
  scheduledAmountPaise: number;
  principalComponentPaise: number | null;
  interestComponentPaise: number | null;
}

export interface EmiScheduleResult {
  canGenerateSchedule: boolean;
  emiAmountPaise: number | null;
  installments: GeneratedInstallment[];
  assumptionNote: string;
}

export interface EmiScheduleInput {
  principalPaise: number;
  interestRatePercent?: number | null;
  interestType: InterestType;
  tenureMonths?: number | null;
  emiAmountPaise?: number | null;
  firstEmiDate?: Date | null;
}

/**
 * Calculates monthly EMI in paise for a standard reducing-balance loan.
 * Only called when principal > 0, tenureMonths > 0, and annualRate >= 0 are explicitly provided.
 */
export function calculateReducingBalanceEmiPaise(
  principalPaise: number,
  annualInterestRatePercent: number,
  tenureMonths: number,
): number {
  assertPositivePaise(principalPaise, 'Loan principal');
  if (!Number.isInteger(tenureMonths) || tenureMonths <= 0) {
    throw new RangeError('Tenure must be a positive integer number of months');
  }
  if (!Number.isFinite(annualInterestRatePercent) || annualInterestRatePercent < 0) {
    throw new RangeError('Interest rate must be a non-negative finite number');
  }

  if (annualInterestRatePercent === 0) {
    return Math.round(principalPaise / tenureMonths);
  }

  const r = annualInterestRatePercent / 1200;
  const factor = Math.pow(1 + r, tenureMonths);
  const emi = (principalPaise * r * factor) / (factor - 1);
  return Math.round(emi);
}

/**
 * Generates an EMI schedule ONLY when sufficient loan terms exist.
 *
 * Financial Rules enforced:
 * - Never invents interest rates or loan terms.
 * - Never fabricates principal/interest split when interest rate or type is unknown.
 * - Explains calculation assumptions transparently.
 */
export function generateEmiSchedule(input: EmiScheduleInput): EmiScheduleResult {
  const {
    principalPaise,
    interestRatePercent,
    interestType,
    tenureMonths,
    emiAmountPaise,
    firstEmiDate,
  } = input;

  assertPositivePaise(principalPaise, 'Loan principal');

  if (!tenureMonths || !Number.isInteger(tenureMonths) || tenureMonths <= 0 || !firstEmiDate) {
    return {
      canGenerateSchedule: false,
      emiAmountPaise: emiAmountPaise ?? null,
      installments: [],
      assumptionNote:
        'Amortization schedule not generated: tenure (months) and first EMI date are required. No terms were invented.',
    };
  }

  const zonedStart = toZonedDate(firstEmiDate);

  // Case 1: Full reducing-balance amortization available
  if (
    interestType === 'reducing' &&
    typeof interestRatePercent === 'number' &&
    Number.isFinite(interestRatePercent) &&
    interestRatePercent >= 0
  ) {
    const computedEmi =
      emiAmountPaise && emiAmountPaise > 0
        ? assertPositivePaise(emiAmountPaise, 'EMI amount')
        : calculateReducingBalanceEmiPaise(principalPaise, interestRatePercent, tenureMonths);

    const monthlyRate = interestRatePercent / 1200;
    const installments: GeneratedInstallment[] = [];
    let remainingPrincipal = principalPaise;

    for (let i = 1; i <= tenureMonths; i++) {
      const dueDate = new Date(addMonths(zonedStart, i - 1).getTime());
      const interest = Math.round(remainingPrincipal * monthlyRate);
      let principalComp: number;
      let scheduled: number;

      if (i === tenureMonths) {
        // Final installment clears exact remaining principal
        principalComp = remainingPrincipal;
        scheduled = addPaise(principalComp, interest);
      } else {
        principalComp = Math.max(
          0,
          Math.min(remainingPrincipal, subtractPaise(computedEmi, interest)),
        );
        scheduled = computedEmi;
      }

      remainingPrincipal = subtractPaise(remainingPrincipal, principalComp);

      installments.push({
        installmentNumber: i,
        dueDate,
        scheduledAmountPaise: scheduled,
        principalComponentPaise: principalComp,
        interestComponentPaise: interest,
      });
    }

    return {
      canGenerateSchedule: true,
      emiAmountPaise: computedEmi,
      installments,
      assumptionNote: `Calculated using monthly reducing balance at ${interestRatePercent}% p.a. over ${tenureMonths} months. Paise rounded per installment; final installment adjusts to clear exact principal.`,
    };
  }

  // Case 2: Flat-rate interest explicitly provided
  if (
    interestType === 'flat' &&
    typeof interestRatePercent === 'number' &&
    Number.isFinite(interestRatePercent) &&
    interestRatePercent >= 0
  ) {
    const totalInterest = Math.round(
      (principalPaise * interestRatePercent * (tenureMonths / 12)) / 100,
    );
    const basePrincipal = Math.floor(principalPaise / tenureMonths);
    const baseInterest = Math.floor(totalInterest / tenureMonths);
    const installments: GeneratedInstallment[] = [];

    let accPrincipal = 0;
    let accInterest = 0;

    for (let i = 1; i <= tenureMonths; i++) {
      const dueDate = new Date(addMonths(zonedStart, i - 1).getTime());
      const principalComp =
        i === tenureMonths ? subtractPaise(principalPaise, accPrincipal) : basePrincipal;
      const interestComp =
        i === tenureMonths ? subtractPaise(totalInterest, accInterest) : baseInterest;
      accPrincipal = addPaise(accPrincipal, principalComp);
      accInterest = addPaise(accInterest, interestComp);

      installments.push({
        installmentNumber: i,
        dueDate,
        scheduledAmountPaise: addPaise(principalComp, interestComp),
        principalComponentPaise: principalComp,
        interestComponentPaise: interestComp,
      });
    }

    return {
      canGenerateSchedule: true,
      emiAmountPaise: installments[0]?.scheduledAmountPaise ?? null,
      installments,
      assumptionNote: `Calculated using flat interest at ${interestRatePercent}% p.a. over ${tenureMonths} months (principal & interest split evenly with remainder on final installment).`,
    };
  }

  // Case 3: Known EMI amount, tenure, and first date — but NO interest rate/type.
  // Generate payment schedule WITHOUT guessing principal/interest breakdown.
  if (emiAmountPaise && emiAmountPaise > 0) {
    const validEmi = assertPositivePaise(emiAmountPaise, 'EMI amount');
    const installments: GeneratedInstallment[] = [];
    for (let i = 1; i <= tenureMonths; i++) {
      const dueDate = new Date(addMonths(zonedStart, i - 1).getTime());
      installments.push({
        installmentNumber: i,
        dueDate,
        scheduledAmountPaise: validEmi,
        principalComponentPaise: null,
        interestComponentPaise: null,
      });
    }

    return {
      canGenerateSchedule: true,
      emiAmountPaise: validEmi,
      installments,
      assumptionNote:
        'Scheduled cash outflow generated from explicit EMI amount and tenure. Principal/interest breakdown is left unknown because interest terms were not provided.',
    };
  }

  return {
    canGenerateSchedule: false,
    emiAmountPaise: null,
    installments: [],
    assumptionNote:
      'Schedule not generated: provide either (interest rate + interest type) or an explicit EMI amount along with tenure and first EMI date.',
  };
}

/**
 * Computes the accurate status of an EMI installment.
 *
 * CRITICAL FINANCIAL RULE:
 * Passing a due date NEVER marks an installment as paid!
 * Only recorded payment records (paidAmountPaise) can transition an installment to paid/partially_paid.
 */
export function computeInstallmentStatus(
  scheduledAmountPaise: number,
  paidAmountPaise: number,
  dueDate: Date | string,
  now: Date = new Date(),
): InstallmentStatus {
  assertPositivePaise(scheduledAmountPaise, 'Scheduled EMI amount');
  assertNonNegativePaise(paidAmountPaise, 'Paid EMI amount');

  if (paidAmountPaise >= scheduledAmountPaise) {
    return 'paid';
  }

  const { start: todayStart, end: todayEnd } = getDayBoundsInTz(now);
  const dueMs = new Date(dueDate).getTime();

  if (dueMs < todayStart.getTime()) {
    return 'overdue';
  }

  if (paidAmountPaise > 0) {
    return 'partially_paid';
  }

  if (dueMs <= todayEnd.getTime()) {
    return 'due';
  }

  return 'upcoming';
}

/**
 * Validates and applies an installment payment.
 * Prevents overpayment beyond the scheduled installment amount.
 */
export function applyInstallmentPaymentCalculation(
  scheduledAmountPaise: number,
  currentPaidPaise: number,
  paymentAmountPaise: number,
  dueDate: Date | string,
  now: Date = new Date(),
): {
  newPaidPaise: number;
  newRemainingPaise: number;
  newStatus: InstallmentStatus;
} {
  assertPositivePaise(scheduledAmountPaise, 'Scheduled EMI amount');
  assertNonNegativePaise(currentPaidPaise, 'Current paid amount');
  assertPositivePaise(paymentAmountPaise, 'Payment amount');

  const remaining = subtractPaise(scheduledAmountPaise, currentPaidPaise);
  if (remaining <= 0) {
    throw new Error('This EMI installment is already fully paid');
  }
  if (paymentAmountPaise > remaining) {
    throw new Error('Payment exceeds remaining amount due for this EMI installment');
  }

  const newPaidPaise = addPaise(currentPaidPaise, paymentAmountPaise);
  const newRemainingPaise = subtractPaise(scheduledAmountPaise, newPaidPaise);
  const newStatus = computeInstallmentStatus(scheduledAmountPaise, newPaidPaise, dueDate, now);

  return {
    newPaidPaise,
    newRemainingPaise,
    newStatus,
  };
}
