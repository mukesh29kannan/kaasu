import { getPortfolio } from './portfolio.service';
import { UserSettingsModel } from '@/models/UserSettings';
import { LoanInstallmentModel } from '@/models/LoanInstallment';
import mongoose from 'mongoose';
import { withDbTransaction } from '@/lib/db/mongoose';
import { dbAll } from '@/lib/db/mongoose';
import { listTransactions, type ListTransactionsFilter } from './transaction.service';
import { listAccounts } from './account.service';
import { listCategories } from './category.service';
import { listPeopleWithBalances } from './person.service';
import { listObligations, listRepayments } from './obligation.service';
import { listLoansWithOverview } from './loan.service';
import { getDashboardSummary } from './dashboard.service';
import { paiseToRupeeString } from '@/lib/money/paise';
import { toISODateIST } from '@/lib/utils/date';
import { recordAuditLog } from './audit.service';

/**
 * Escapes CSV values per RFC-4180 and mitigates CSV formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function buildTransactionsCsv(
  userId: string,
  filter: ListTransactionsFilter = {},
): Promise<string> {
  // Iterate every page inside one snapshot, with no silent truncation.
  const allRows: string[] = [];
  const header = [
    'Date (IST)',
    'Type',
    'Amount (INR)',
    'Account',
    'Destination Account',
    'Category',
    'Person',
    'Loan',
    'Description',
    'Notes',
    'Status',
  ];
  allRows.push(header.map(escapeCsvCell).join(','));

  let page = 1;
  const limit = 100;
  let totalPages = 1;

  while (page <= totalPages) {
    const res = await listTransactions(userId, { ...filter, page, limit });
    totalPages = res.totalPages;
    for (const tx of res.items) {
      allRows.push(
        [
          toISODateIST(tx.date),
          tx.type,
          paiseToRupeeString(tx.amountPaise),
          tx.accountName ?? '',
          tx.toAccountName ?? '',
          tx.categoryName ?? '',
          tx.personName ?? '',
          tx.loanName ?? '',
          tx.description,
          tx.notes ?? '',
          tx.isReversed ? 'Reversed' : 'Posted',
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
    page += 1;
  }

  await recordAuditLog({
    userId,
    action: 'EXPORT_TRANSACTIONS_CSV',
    entityType: 'Export',
    metadata: { rowCount: allRows.length - 1 },
  });

  // Prefix UTF-8 BOM for clean INR / Excel compatibility
  return `\uFEFF${allRows.join('\r\n')}\r\n`;
}

async function buildUserDataJson(userId: string) {
  const [summary, accounts, categories, people, obligations, repayments, loans, txPage] =
    await dbAll([
      () => getDashboardSummary(userId),
      () => listAccounts(userId, true),
      () => listCategories(userId, undefined, true),
      () => listPeopleWithBalances(userId),
      () => listObligations(userId),
      () => listRepayments(userId),
      () => listLoansWithOverview(userId),
      () => listTransactions(userId, { page: 1, limit: 100 }),
    ]);

  const transactions = [...txPage.items];
  for (let page = 2; page <= txPage.totalPages; page += 1) {
    transactions.push(...(await listTransactions(userId, { page, limit: 100 })).items);
  }

  await recordAuditLog({
    userId,
    action: 'EXPORT_USER_DATA_JSON',
    entityType: 'Export',
  });

  return {
    exportedAt: new Date().toISOString(),
    product: 'KAASU',
    currency: 'INR',
    locale: 'en-IN',
    timezone: 'Asia/Kolkata',
    summary: {
      totalAvailableBalanceInr: paiseToRupeeString(summary.totalAvailableBalancePaise),
      currentMonthIncomeInr: paiseToRupeeString(summary.currentMonthIncomePaise),
      currentMonthExpenseInr: paiseToRupeeString(summary.currentMonthExpensePaise),
      outstandingReceivablesInr: paiseToRupeeString(summary.outstandingReceivablesPaise),
      outstandingPayablesInr: paiseToRupeeString(summary.outstandingPayablesPaise),
      activeLoanCount: summary.activeLoanCount,
      monthlyEmiObligationInr: paiseToRupeeString(summary.monthlyEmiObligationPaise),
    },
    accounts,
    categories,
    people,
    obligations,
    repayments,
    loans: loans.loans,
    recentTransactions: txPage.items,
    transactions,
    portfolio: await getPortfolio(userId),
    settings: await UserSettingsModel.findOne({ userId: new mongoose.Types.ObjectId(userId) })
      .select('-_id -__v -userId')
      .lean(),
    installments: await LoanInstallmentModel.find({ userId: new mongoose.Types.ObjectId(userId) })
      .sort({ loanId: 1, installmentNumber: 1 })
      .lean(),
  };
}

export async function exportTransactionsCsv(
  userId: string,
  filter: ListTransactionsFilter = {},
): Promise<string> {
  return withDbTransaction(() => buildTransactionsCsv(userId, filter));
}
export async function exportUserDataJson(userId: string) {
  return withDbTransaction(() => buildUserDataJson(userId));
}
