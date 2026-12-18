'use client';

import { PageIntro } from '@/components/ui/page-intro';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, Landmark, Plus } from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState, ErrorState, ListSkeleton, StatCardSkeleton } from '@/components/ui/states';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { apiFetch, readCachedGet } from '@/lib/api/client';
import { formatDateIN } from '@/lib/utils/date';
import type { LoansOverviewDTO } from '@/services/loan.service';

export default function LoansPage() {
  const { openAction, refreshCounter } = useQuickActions();
  const cachedLoans = readCachedGet<LoansOverviewDTO>('/api/loans') ?? null;
  const [data, setData] = React.useState<LoansOverviewDTO | null>(cachedLoans);
  const [loading, setLoading] = React.useState(!cachedLoans);
  const [error, setError] = React.useState<string | null>(null);

  const beginloadLoans = useRequestGate();
  const loadLoans = React.useCallback(async () => {
    const isCurrent = beginloadLoans();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<LoansOverviewDTO>('/api/loans');
      if (!isCurrent()) return;
      setData(res);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : 'Failed to load loans');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginloadLoans]);

  React.useEffect(() => {
    loadLoans();
  }, [loadLoans, refreshCounter]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <ListSkeleton rows={4} />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error || 'Unable to load loans'} onRetry={loadLoans} />;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageIntro className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="page-heading">Loans &amp; EMI</h1>
          <p className="text-xs text-foreground-secondary">
            Track outstanding principal, scheduled payments and overdue installments.
          </p>
        </div>
        <Button
          size="sm"
          variant="primary"
          onClick={() => openAction('loan')}
          className="self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Loan
        </Button>
      </PageIntro>

      {/* Unified Liabilities Metric Ribbon */}
      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-divider">
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Active Loans</p>
            <p className="mt-1.5 text-xl sm:text-2xl font-semibold tabular-nums">
              {data.summary.activeLoanCount}
            </p>
            <p className="text-[11px] text-foreground-muted mt-1">
              {data.summary.paidCount} EMI{data.summary.paidCount === 1 ? '' : 's'} paid
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Monthly EMI</p>
            <MoneyDisplay
              paise={data.summary.monthlyEmiObligationPaise}
              tone={data.summary.monthlyEmiObligationPaise > 0 ? 'warning' : 'muted'}
              className="mt-1.5 block text-xl sm:text-2xl font-semibold"
            />
            <p className="text-[11px] text-foreground-muted mt-1">Scheduled outflow</p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Overdue EMIs</p>
            <p
              className={`mt-1.5 text-xl sm:text-2xl font-semibold tabular-nums ${
                data.summary.overdueCount > 0 ? 'text-danger' : 'text-success'
              }`}
            >
              {data.summary.overdueCount}
            </p>
            <p className="text-[11px] text-foreground-muted mt-1">Unpaid past due</p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Tracked Principal</p>
            {data.summary.totalKnownOutstandingPaise !== null ? (
              <MoneyDisplay
                paise={data.summary.totalKnownOutstandingPaise}
                className="mt-1.5 block text-xl sm:text-2xl font-semibold"
              />
            ) : (
              <p className="mt-1.5 font-mono text-sm text-foreground-muted">Not Set</p>
            )}
            <p className="text-[11px] text-foreground-muted mt-1">
              {data.summary.hasUnknownPrincipal ? 'Partial principal data' : 'All loans tracked'}
            </p>
          </div>
        </div>
      </Card>

      {data.overdueEmis.length > 0 && (
        <Card className="border-danger/35 bg-danger/5">
          <CardHeader>
            <div className="flex items-center gap-2 text-danger">
              <AlertTriangle className="h-4 w-4" />
              <CardTitle className="text-danger">Overdue Installments</CardTitle>
            </div>
            <Badge variant="danger">{data.overdueEmis.length} Overdue</Badge>
          </CardHeader>
          <div className="divide-y divide-danger/15">
            {data.overdueEmis.map((emi) => (
              <Link
                key={emi.id}
                href={`/loans/${emi.loanId}`}
                className="flex items-center justify-between px-5 py-3.5 hover:bg-danger/10 transition-colors"
              >
                <div>
                  <p className="text-sm font-medium">
                    {emi.loanName} — Installment #{emi.installmentNumber}
                  </p>
                  <p className="font-mono text-[11px] text-foreground-secondary mt-0.5">
                    {emi.lender} · Due {formatDateIN(emi.dueDate)}
                  </p>
                </div>
                <div className="text-right">
                  <MoneyDisplay
                    paise={emi.remainingAmountPaise}
                    tone="expense"
                    className="text-sm font-semibold"
                  />
                  <p className="text-[11px] text-primary mt-0.5">Record payment →</p>
                </div>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {data.loans.length === 0 ? (
        <EmptyState
          icon={<Landmark className="h-5 w-5" />}
          code="No Loans"
          title="No loans tracked yet"
          description="Add a home, vehicle, personal, education, or credit card EMI loan to track schedules accurately."
          action={
            <Button size="sm" onClick={() => openAction('loan')}>
              <Plus className="h-3.5 w-3.5" />
              Add First Loan
            </Button>
          }
        />
      ) : (
        <div className="record-list">
          {data.loans.map((loan) => (
            <Link key={loan.id} href={`/loans/${loan.id}`} className="record-link block">
              <div className="loan-record record-row">
                <div className="record-identity flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-[15px] font-semibold tracking-[-0.015em]">{loan.name}</h3>
                      <Badge
                        variant={
                          loan.status === 'closed'
                            ? 'success'
                            : loan.status === 'defaulted'
                              ? 'danger'
                              : 'default'
                        }
                      >
                        {loan.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-foreground-secondary mt-1">
                      {loan.lender} · {loan.loanType.replace(/_/g, ' ')}
                      {loan.interestRatePercent !== null && loan.interestRatePercent !== undefined
                        ? ` · ${loan.interestRatePercent}% (${loan.interestType})`
                        : ''}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-foreground-muted shrink-0" />
                </div>

                <div className="record-metrics ledger-totals grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <span className="text-xs text-foreground-secondary block">Principal</span>
                    <MoneyDisplay
                      paise={loan.principalPaise}
                      className="font-semibold mt-0.5 block"
                    />
                  </div>
                  <div>
                    <span className="text-xs text-foreground-secondary block">EMI</span>
                    {loan.emiAmountPaise ? (
                      <MoneyDisplay
                        paise={loan.emiAmountPaise}
                        tone="warning"
                        className="font-semibold mt-0.5 block"
                      />
                    ) : (
                      <span className="text-xs text-foreground-secondary mt-0.5 block">—</span>
                    )}
                  </div>
                  <div>
                    <span className="text-xs text-foreground-secondary block">Paid</span>
                    <MoneyDisplay
                      paise={loan.totalPaidPaise}
                      tone="income"
                      className="font-semibold mt-0.5 block"
                    />
                  </div>
                </div>

                <div className="record-end flex items-center justify-between gap-3 text-xs text-foreground-secondary">
                  <span>
                    Outstanding Principal:{' '}
                    {loan.outstandingPrincipalPaise !== null &&
                    loan.outstandingPrincipalPaise !== undefined ? (
                      <MoneyDisplay
                        paise={loan.outstandingPrincipalPaise}
                        className="text-xs font-semibold"
                      />
                    ) : (
                      <span className="text-xs text-foreground-muted">Unknown</span>
                    )}
                  </span>
                  <span className="text-xs text-foreground-muted">
                    {loan.tenureMonths ? `${loan.tenureMonths} months` : 'Open'}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
