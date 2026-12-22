import { describe, it, expect } from 'vitest';
import { getCommitments } from '@/lib/money/commitments';
import type { DashboardSummaryDTO } from '@/types/finance';

describe('recorded commitments', () => {
  it('only reports recorded statements, flags changed ledgers, removes duplicate installments and keeps pay and receive separate', () => {
    const data = {
      accounts: [
        {
          id: 'no-statement',
          name: 'Unverified card',
          type: 'credit_card',
          currentBalancePaise: -70000,
        },
        {
          id: 'verified-card',
          name: 'Card',
          type: 'credit_card',
          currentBalancePaise: -80000,
          statement: {
            statementDate: '2026-12-15',
            dueDate: '2027-01-03',
            remainingPaise: 60000,
            balanceAtRecordingPaise: -60000,
          },
        },
        {
          id: 'paid',
          name: 'Paid card',
          type: 'credit_card',
          currentBalancePaise: -1000,
          statement: { remainingPaise: 0 },
        },
      ],
      overdueEmis: [
        {
          id: 'i1',
          loanId: 'l1',
          loanName: 'Loan',
          dueDate: '2026-12-20',
          status: 'overdue',
          remainingAmountPaise: 50000,
          installmentNumber: 1,
        },
      ],
      upcomingEmis: [
        {
          id: 'i1',
          loanId: 'l1',
          dueDate: '2026-12-20',
          status: 'partially_paid',
          remainingAmountPaise: 50000,
        },
      ],
      overdueObligations: [],
      upcomingObligations: [
        {
          id: 'o1',
          personId: 'p1',
          personName: 'Friend',
          direction: 'lent',
          expectedRepaymentDate: '2027-01-02',
          remainingAmountPaise: 100000,
        },
      ],
    } as unknown as DashboardSummaryDTO;
    const items = getCommitments(data);
    expect(items.map((i) => i.id)).toEqual(['emi-i1', 'person-o1', 'card-verified-card']);
    expect(items[1]).toMatchObject({ direction: 'receive', amountPaise: 100000 });
    expect(items[2]).toMatchObject({ direction: 'pay', amountPaise: 60000, needsReview: true });
  });
});
