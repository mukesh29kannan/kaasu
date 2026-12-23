export type AccountType = 'bank' | 'cash' | 'upi' | 'wallet' | 'credit_card' | 'investment';

export type TransactionType =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'money_lent'
  | 'money_borrowed'
  | 'repayment_received'
  | 'repayment_paid'
  | 'emi_payment'
  | 'adjustment';

export type CategoryKind = 'expense' | 'income';
export type ObligationDirection = 'lent' | 'borrowed';
export type ObligationStatus = 'active' | 'partially_repaid' | 'settled' | 'overdue';
export type LoanType = 'personal' | 'home' | 'vehicle' | 'education' | 'credit_card_emi' | 'other';
export type InterestType = 'reducing' | 'flat' | 'unknown';
export type LoanStatus = 'active' | 'closed' | 'defaulted';
export type InstallmentStatus =
  'upcoming' | 'due' | 'overdue' | 'partially_paid' | 'paid' | 'cancelled';
export type ThemePreference = 'dark' | 'light' | 'system';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface AccountDTO {
  id: string;
  name: string;
  type: AccountType;
  openingBalancePaise: number;
  currentBalancePaise: number;
  currency: 'INR';
  institution?: string;
  last4?: string;
  creditLimitPaise?: number | null;
  billingDay?: number | null;
  dueDay?: number | null;
  statement?: {
    statementDate: string;
    dueDate: string;
    remainingPaise: number;
    recordedAt: string;
    balanceAtRecordingPaise: number;
  } | null;
  isDefault: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryDTO {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  isSystem: boolean;
  isArchived: boolean;
}

export interface PersonDTO {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  description?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonBalanceSummary {
  person: PersonDTO;
  totalLentPaise: number;
  totalBorrowedPaise: number;
  outstandingReceivablesPaise: number;
  outstandingPayablesPaise: number;
  activeLendingCount: number;
  activeBorrowingCount: number;
}

export interface TransactionDTO {
  id: string;
  type: TransactionType;
  amountPaise: number;
  date: string;
  accountId: string;
  accountName?: string;
  toAccountId?: string;
  toAccountName?: string;
  categoryId?: string;
  categoryName?: string;
  categoryColor?: string;
  personId?: string;
  personName?: string;
  obligationId?: string;
  loanId?: string;
  loanName?: string;
  installmentId?: string;
  principalComponentPaise?: number | null;
  interestComponentPaise?: number | null;
  description: string;
  notes?: string;
  isReversed: boolean;
  reversedByTransactionId?: string;
  reversesTransactionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedTransactions {
  items: TransactionDTO[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ObligationDTO {
  id: string;
  direction: ObligationDirection;
  personId: string;
  personName?: string;
  personPhone?: string;
  personEmail?: string;
  accountId: string;
  accountName?: string;
  originalAmountPaise: number;
  repaidAmountPaise: number;
  remainingAmountPaise: number;
  date: string;
  expectedRepaymentDate?: string;
  status: ObligationStatus;
  notes?: string;
  transactionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RepaymentDTO {
  id: string;
  obligationId: string;
  direction: ObligationDirection;
  personId: string;
  personName?: string;
  personPhone?: string;
  personEmail?: string;
  accountId: string;
  accountName?: string;
  amountPaise: number;
  date: string;
  notes?: string;
  transactionId: string;
  createdAt: string;
}

export interface PersonDetailDTO extends PersonBalanceSummary {
  lendingRecords: ObligationDTO[];
  borrowingRecords: ObligationDTO[];
  repayments: RepaymentDTO[];
  transactions: TransactionDTO[];
  transactionTotal: number;
}

export interface LoanDTO {
  id: string;
  lender: string;
  name: string;
  loanType: LoanType;
  principalPaise: number;
  interestRatePercent?: number | null;
  interestType: InterestType;
  startDate: string;
  tenureMonths?: number | null;
  emiAmountPaise?: number | null;
  emiDueDay?: number | null;
  firstEmiDate?: string | null;
  outstandingPrincipalPaise?: number | null;
  totalPaidPaise: number;
  notes?: string;
  status: LoanStatus;
  scheduleAssumptionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LoanInstallmentDTO {
  id: string;
  loanId: string;
  loanName?: string;
  lender?: string;
  installmentNumber: number;
  dueDate: string;
  scheduledAmountPaise: number;
  principalComponentPaise?: number | null;
  interestComponentPaise?: number | null;
  paidAmountPaise: number;
  remainingAmountPaise: number;
  status: InstallmentStatus;
  paidAt?: string | null;
}

export interface LoansOverviewDTO {
  loans: LoanDTO[];
  upcomingEmis: LoanInstallmentDTO[];
  overdueEmis: LoanInstallmentDTO[];
  summary: {
    activeLoanCount: number;
    monthlyEmiObligationPaise: number;
    totalKnownOutstandingPaise: number | null;
    hasUnknownPrincipal: boolean;
    overdueCount: number;
    paidCount: number;
  };
}

export interface LoanDetailDTO {
  loan: LoanDTO;
  installments: LoanInstallmentDTO[];
  payments: TransactionDTO[];
}

export interface DashboardSummaryDTO {
  monthlyBudgetPaise?: number | null;
  totalAvailableBalancePaise: number;
  currentMonthIncomePaise: number;
  currentMonthExpensePaise: number;
  totalMoneyLentPaise: number;
  totalMoneyBorrowedPaise: number;
  outstandingReceivablesPaise: number;
  outstandingPayablesPaise: number;
  activeLoanCount: number;
  monthlyEmiObligationPaise: number;
  totalKnownLoanOutstandingPaise: number | null;
  hasUnknownLoanPrincipal: boolean;
  upcomingEmis: LoanInstallmentDTO[];
  overdueEmis: LoanInstallmentDTO[];
  overdueObligations: ObligationDTO[];
  upcomingObligations?: ObligationDTO[];
  generatedAt?: string;
  recentTransactions: TransactionDTO[];
  accounts: AccountDTO[];
  monthlySpendingByCategory: Array<{
    categoryId: string;
    categoryName: string;
    color: string;
    totalPaise: number;
  }>;
  monthlyTrend: Array<{
    monthKey: string;
    label: string;
    incomePaise: number;
    expensePaise: number;
  }>;
  systemStatus: {
    databaseConnected: boolean;
    sessionActive: boolean;
    timezone: string;
    monthLabel: string;
  };
}

export interface AnalyticsDTO {
  period: {
    startDate: string;
    endDate: string;
    months: number;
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
    netPaise: number;
  }>;
  expenseByCategory: Array<{
    categoryId: string;
    categoryName: string;
    color: string;
    totalPaise: number;
    percentage: number;
  }>;
  loanOverview: {
    activeLoanCount: number;
    monthlyEmiObligationPaise: number;
    totalKnownOutstandingPaise: number | null;
    overdueCount: number;
  };
  monthOverMonth?: {
    currentMonthLabel: string;
    previousMonthLabel: string;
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
  cashflowForecast?: {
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

export interface GlobalSearchResults {
  transactions: Array<{
    id: string;
    description: string;
    type: string;
    amountPaise: number;
    date: string;
  }>;
  people: Array<{
    id: string;
    name: string;
    description?: string;
  }>;
  loans: Array<{
    id: string;
    name: string;
    lender: string;
    status: string;
  }>;
  categories: Array<{
    id: string;
    name: string;
    kind: string;
    color: string;
  }>;
}

export interface UserSettingsDTO {
  name: string;
  email: string;
  theme: ThemePreference;
  currency: 'INR';
  locale: 'en-IN';
  timezone: string;
  defaultAccountId: string | null;
  showPaise: boolean;
  monthlyBudgetPaise: number | null;
}
