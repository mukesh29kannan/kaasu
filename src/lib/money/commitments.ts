import type { DashboardSummaryDTO } from '@/types/finance';

export interface Commitment {
  id: string;
  title: string;
  date: string;
  amountPaise: number;
  direction: 'pay' | 'receive';
  kind: 'card' | 'emi' | 'person';
  detail: string;
  targetId: string;
  needsReview?: boolean;
}

// A card statement is a recorded bank amount, never inferred from the current account debt.
// Return separate pay and receive records; never net them or assert funds are available.
export function getCommitments(data: DashboardSummaryDTO): Commitment[] {
  const entries: Commitment[] = [];
  for (const card of data.accounts) {
    const statement = card.statement;
    if (
      card.type !== 'credit_card' ||
      card.isArchived ||
      !statement ||
      statement.remainingPaise <= 0
    )
      continue;
    entries.push({
      id: 'card-' + card.id,
      title: card.name,
      date: statement.dueDate,
      amountPaise: statement.remainingPaise,
      direction: 'pay',
      kind: 'card',
      targetId: card.id,
      detail: 'Recorded statement',
      needsReview: statement.balanceAtRecordingPaise !== card.currentBalancePaise,
    });
  }
  const seen = new Set<string>();
  for (const emi of [...data.overdueEmis, ...data.upcomingEmis]) {
    if (
      seen.has(emi.id) ||
      emi.remainingAmountPaise <= 0 ||
      emi.status === 'paid' ||
      emi.status === 'cancelled'
    )
      continue;
    seen.add(emi.id);
    entries.push({
      id: 'emi-' + emi.id,
      title: emi.loanName || 'Loan EMI',
      date: emi.dueDate,
      amountPaise: emi.remainingAmountPaise,
      direction: 'pay',
      kind: 'emi',
      targetId: emi.loanId,
      detail: 'Installment ' + emi.installmentNumber,
    });
  }
  for (const item of [...data.overdueObligations, ...(data.upcomingObligations ?? [])]) {
    if (!item.expectedRepaymentDate || seen.has(item.id) || item.remainingAmountPaise <= 0)
      continue;
    seen.add(item.id);
    entries.push({
      id: 'person-' + item.id,
      title: item.personName || 'Personal balance',
      date: item.expectedRepaymentDate,
      amountPaise: item.remainingAmountPaise,
      direction: item.direction === 'lent' ? 'receive' : 'pay',
      kind: 'person',
      targetId: item.personId,
      detail: item.direction === 'lent' ? 'Expected repayment' : 'Agreed repayment',
    });
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
