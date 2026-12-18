'use client';

import { BalancePanel } from '@/components/tree/balance-panel';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import * as React from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { motion } from 'motion/react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CreditCard,
  HandCoins,
  Landmark,
  Receipt,
  Smartphone,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState, ErrorState, HeroTreeSkeleton } from '@/components/ui/states';
import { TransactionRow } from '@/components/ui/transaction-row';
import { BlurFade } from '@/components/animata/wave-reveal';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { apiFetch, readCachedGet } from '@/lib/api/client';
import { KAASU_EASE } from '@/lib/motion';
import { formatPaise, formatPaiseCompact } from '@/lib/money/paise';
import { formatDateIN, toZonedDate } from '@/lib/utils/date';
import type { DashboardSummaryDTO } from '@/types/finance';

function getAccountIcon(type: string) {
  switch (type) {
    case 'bank':
      return Building2;
    case 'upi':
      return Smartphone;
    case 'cash':
      return Banknote;
    case 'credit_card':
      return CreditCard;
    case 'investment':
      return TrendingUp;
    default:
      return Wallet;
  }
}

function getIstGreeting(): string {
  const hour = toZonedDate(new Date()).getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeOverview({
  initialData,
  initialName,
}: {
  initialData: DashboardSummaryDTO | null;
  initialName: string;
}) {
  const { data: session } = useSession();
  const { openAction, refreshCounter } = useQuickActions();
  const cachedDashboard =
    initialData ?? readCachedGet<DashboardSummaryDTO>('/api/dashboard') ?? null;
  const [data, setData] = React.useState<DashboardSummaryDTO | null>(cachedDashboard);
  const [greeting, setGreeting] = React.useState(() => getIstGreeting());
  const [loading, setLoading] = React.useState(!cachedDashboard);
  const [error, setError] = React.useState<string | null>(null);

  const beginloadDashboard = useRequestGate();
  React.useEffect(() => {
    if (initialData) setData(initialData);
  }, [initialData]);
  const loadDashboard = React.useCallback(async () => {
    const isCurrent = beginloadDashboard();
    setLoading(true);
    setError(null);
    try {
      const summary = await apiFetch<DashboardSummaryDTO>('/api/dashboard');
      if (!isCurrent()) return;
      setData(summary);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : 'Failed to load overview');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginloadDashboard]);

  const handledRefresh = React.useRef(initialData ? refreshCounter : -1);
  React.useEffect(() => {
    if (handledRefresh.current !== refreshCounter) {
      handledRefresh.current = refreshCounter;
      void loadDashboard();
    }
    const resume = () => {
      if (document.visibilityState === 'visible') {
        setGreeting(getIstGreeting());
        void loadDashboard();
      }
    };
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [loadDashboard, refreshCounter]);

  if (loading && !data) {
    return <HeroTreeSkeleton />;
  }

  if (error && !data) {
    return (
      <ErrorState
        title="Unable to load your overview"
        message={error || 'Unknown error'}
        onRetry={loadDashboard}
      />
    );
  }

  if (!data) {
    return <HeroTreeSkeleton />;
  }

  const firstName = (session?.user?.name || initialName).trim().split(' ')[0] || 'there';
  const overdueTotalCount = data.overdueEmis.length + data.overdueObligations.length;
  const trend = data.monthlyTrend ?? [];
  const hasTrendData = trend.some((m) => m.expensePaise > 0 || m.incomePaise > 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 justify-between">
        <div>
          <p className="cred-kicker mb-1">OVERVIEW · KAASU</p>
          <h1 suppressHydrationWarning className="page-heading [overflow-wrap:anywhere]">
            {greeting}, {firstName}
          </h1>
        </div>
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] tabular-nums text-foreground-muted">
          {data.systemStatus.monthLabel}
        </p>
      </div>

      {error && (
        <div
          role="status"
          className="rounded-lg border border-warning/25 bg-warning/5 p-3 text-sm text-foreground-secondary"
        >
          Could not refresh the overview. Showing the last loaded balances.{' '}
          <button className="font-medium text-primary underline" onClick={loadDashboard}>
            Retry
          </button>
        </div>
      )}
      <BalancePanel data={data} />

      {/* Overdue Alert Strip (Quiet, Actionable, Only Shown When Real Overdue Items Exist) */}
      {overdueTotalCount > 0 && (
        <BlurFade delay={0.04}>
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-none border border-danger/45 bg-danger/[0.06] px-4 py-3.5 sm:px-5"
          >
            <div className="flex items-start sm:items-center gap-3 text-xs">
              <AlertTriangle className="h-4 w-4 text-danger shrink-0 mt-0.5 sm:mt-0" />
              <div className="leading-relaxed">
                <span className="font-semibold text-danger mr-2">Attention required</span>
                <span className="text-foreground">
                  {data.overdueEmis.length} overdue EMI{data.overdueEmis.length === 1 ? '' : 's'}{' '}
                  and {data.overdueObligations.length} overdue balance
                  {data.overdueObligations.length === 1 ? '' : 's'}.
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {data.overdueEmis.length > 0 && (
                <Button asChild size="sm" variant="danger">
                  <Link href="/loans">Review EMIs</Link>
                </Button>
              )}
              {data.overdueObligations.some((o) => o.direction === 'lent') && (
                <Button asChild size="sm" variant="secondary">
                  <Link href="/lending">Review lending</Link>
                </Button>
              )}
              {data.overdueObligations.some((o) => o.direction === 'borrowed') && (
                <Button asChild size="sm" variant="secondary">
                  <Link href="/borrowing">Review borrowing</Link>
                </Button>
              )}
            </div>
          </div>
        </BlurFade>
      )}

      {/* Quick Actions — CRED Sharp Monochrome Tiles */}
      <BlurFade delay={0.06}>
        <div className="grove-actions">
          {(
            [
              {
                label: 'Add Expense',
                short: 'Expense',
                kicker: 'Outflow',
                icon: ArrowUpRight,
                action: 'expense',
              },
              {
                label: 'Add Income',
                short: 'Income',
                kicker: 'Inflow',
                icon: ArrowDownLeft,
                action: 'income',
              },
              {
                label: 'Lend Money',
                short: 'Lend',
                kicker: 'Receivable',
                icon: HandCoins,
                action: 'lend',
              },
              {
                label: 'Repayment',
                short: 'Repay',
                kicker: 'Settle',
                icon: Receipt,
                action: 'repayment',
              },
            ] as const
          ).map(({ label, short, kicker, icon: Icon, action }) => (
            <button
              key={action}
              type="button"
              aria-label={label}
              onClick={() => openAction(action)}
            >
              <div className="min-w-0">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-foreground-muted">
                  {kicker}
                </span>
                <span className="mt-0.5 block text-sm font-bold text-foreground sm:hidden">
                  {short}
                </span>
                <span className="mt-0.5 hidden text-sm font-bold text-foreground sm:block">
                  {label}
                </span>
              </div>
              <span className="qa-icon">
                <Icon size={16} />
              </span>
            </button>
          ))}
        </div>
      </BlurFade>

      {/* Independent Receivables & Payables Strip (Never Offset) */}
      <div className="grove-debts">
        <Link href="/lending">
          <span>
            Owed to you <ArrowRight size={13} />
          </span>
          <MoneyDisplay
            paise={data.outstandingReceivablesPaise}
            tone={data.outstandingReceivablesPaise > 0 ? 'info' : 'muted'}
          />
        </Link>
        <Link href="/borrowing">
          <span>
            You owe <ArrowRight size={13} />
          </span>
          <MoneyDisplay
            paise={data.outstandingPayablesPaise}
            tone={data.outstandingPayablesPaise > 0 ? 'expense' : 'muted'}
          />
        </Link>
      </div>

      {/* Accounts Overview */}
      <BlurFade delay={0.14}>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="cred-kicker">ACCOUNTS</p>
              <h2 className="mt-0.5 font-editorial text-lg font-bold leading-tight">
                Linked Balances
              </h2>
            </div>
            <Button size="sm" variant="secondary" onClick={() => openAction('account')}>
              <Wallet className="h-3.5 w-3.5" />
              Add Account
            </Button>
          </div>

          {data.accounts.length === 0 ? (
            <EmptyState
              code="No Accounts"
              title="No accounts added yet"
              description="Add a bank account, UPI wallet, or cash balance to start tracking."
              action={
                <Button size="sm" onClick={() => openAction('account')}>
                  Add Account
                </Button>
              }
            />
          ) : (
            <div className="overflow-hidden rounded-none border border-border divide-y divide-divider">
              {data.accounts.map((acc) => {
                const AccIcon = getAccountIcon(acc.type);
                return (
                  <Link
                    key={acc.id}
                    href={`/activity?accountId=${acc.id}`}
                    className="group flex items-center justify-between bg-surface px-4 py-3.5 hover:bg-surface-elevated transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-none border border-border bg-background text-foreground-secondary group-hover:border-foreground group-hover:text-foreground transition-colors">
                        <AccIcon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold truncate text-foreground">
                            {acc.name}
                          </span>
                          {acc.isDefault && <Badge variant="default">Default</Badge>}
                        </div>
                        <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-foreground-muted mt-0.5">
                          {acc.type.replace(/_/g, ' ')}
                          {acc.last4 ? ` · •••• ${acc.last4}` : ''}
                        </p>
                      </div>
                    </div>
                    <MoneyDisplay
                      paise={acc.currentBalancePaise}
                      className="text-[14px] font-bold shrink-0 text-right ml-3"
                    />
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </BlurFade>

      {/* Spending Trend + Loans & EMI Pulse */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <BlurFade delay={0.08} className="lg:col-span-7">
          <Card className="h-full">
            <CardHeader>
              <div>
                <CardTitle>Money in, money out</CardTitle>
                <p className="text-xs text-foreground-muted mt-0.5">Last 6 months</p>
              </div>
              <Link
                href="/insights"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Full analytics <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent>
              {!hasTrendData ? (
                <div className="py-10 text-center">
                  <p className="text-xs text-foreground-secondary">
                    Your 6-month trend will appear here as you record income and expenses.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-end gap-4 font-mono text-[10.5px] uppercase tracking-[0.14em] text-foreground-secondary">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-none bg-foreground" />
                      Income
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-none bg-chart-2" />
                      Expenses
                    </span>
                  </div>
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={trend}
                        margin={{ top: 6, right: 4, left: 4, bottom: 0 }}
                        barGap={6}
                      >
                        <CartesianGrid
                          vertical={false}
                          stroke="hsl(var(--border))"
                          strokeOpacity={0.75}
                          strokeDasharray="2 4"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: 'hsl(var(--foreground-muted))', fontSize: 10.5 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          width={46}
                          tickFormatter={(value) => formatPaiseCompact(Number(value))}
                          tick={{ fill: 'hsl(var(--foreground-muted))', fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'hsl(var(--foreground) / 0.05)' }}
                          formatter={(value: number, name: string) => [
                            formatPaise(Number(value)),
                            name === 'incomePaise' ? 'Income' : 'Expenses',
                          ]}
                          contentStyle={{
                            backgroundColor: 'hsl(var(--surface))',
                            borderColor: 'hsl(var(--border-strong))',
                            borderRadius: '0px',
                            fontSize: '12px',
                            color: 'hsl(var(--foreground))',
                          }}
                        />
                        <Bar
                          dataKey="incomePaise"
                          name="incomePaise"
                          fill="hsl(var(--chart-1))"
                          radius={[0, 0, 0, 0]}
                          maxBarSize={22}
                          isAnimationActive={false}
                        />
                        <Bar
                          dataKey="expensePaise"
                          name="expensePaise"
                          fill="hsl(var(--chart-2))"
                          radius={[0, 0, 0, 0]}
                          maxBarSize={22}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </BlurFade>

        {/* Loans & Upcoming EMIs */}
        <BlurFade delay={0.11} className="lg:col-span-5">
          <Card className="h-full flex flex-col">
            <CardHeader>
              <div>
                <CardTitle>Monthly EMIs</CardTitle>
                <p className="text-xs text-foreground-muted mt-0.5">
                  {data.activeLoanCount} active loan{data.activeLoanCount === 1 ? '' : 's'}
                </p>
              </div>
              <Link
                href="/loans"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Manage <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between border-b border-divider pb-3.5">
                <MoneyDisplay
                  paise={data.monthlyEmiObligationPaise}
                  className="text-2xl font-bold tracking-[-0.025em]"
                />
                <div className="flex h-9 w-9 items-center justify-center rounded-none border border-border bg-background text-foreground">
                  <Landmark className="h-4 w-4" />
                </div>
              </div>

              {data.upcomingEmis.length === 0 ? (
                <p className="text-xs text-foreground-muted py-3">
                  No upcoming EMI installments scheduled.
                </p>
              ) : (
                <div className="divide-y divide-divider -mx-4 sm:-mx-5">
                  {data.upcomingEmis.slice(0, 3).map((emi) => (
                    <Link
                      key={emi.id}
                      href={`/loans/${emi.loanId}`}
                      className="flex items-center justify-between px-4 sm:px-5 py-2.5 hover:bg-surface-elevated/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium truncate text-foreground">
                          {emi.loanName} #{emi.installmentNumber}
                        </p>
                        <p className="text-[11px] tabular-nums text-foreground-muted mt-0.5">
                          Due {formatDateIN(emi.dueDate)}
                        </p>
                      </div>
                      <div className="text-right ml-3 shrink-0">
                        <MoneyDisplay
                          paise={emi.remainingAmountPaise}
                          className="text-[13px] font-semibold"
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </BlurFade>
      </div>

      {/* Bottom Split: Recent Transactions + Expense Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <BlurFade delay={0.16} className="lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>Recent Transactions</CardTitle>
              <Link
                href="/activity"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            {data.recentTransactions.length === 0 ? (
              <CardContent>
                <EmptyState
                  code="No Activity"
                  title="No transactions yet"
                  description="Record your first expense, income, or transfer to populate your feed."
                  action={
                    <Button size="sm" onClick={() => openAction('expense')}>
                      Record Transaction
                    </Button>
                  }
                />
              </CardContent>
            ) : (
              <div className="divide-y divide-divider">
                {data.recentTransactions.map((tx) => (
                  <TransactionRow key={tx.id} tx={tx} />
                ))}
              </div>
            )}
          </Card>
        </BlurFade>

        <BlurFade delay={0.18} className="lg:col-span-4">
          <Card className="h-full">
            <CardHeader>
              <div>
                <CardTitle>Expense Breakdown</CardTitle>
                <p className="text-xs text-foreground-muted mt-0.5">This month</p>
              </div>
              <Link href="/insights" className="text-xs font-medium text-primary hover:underline">
                Details
              </Link>
            </CardHeader>
            <CardContent>
              {data.monthlySpendingByCategory.length === 0 ? (
                <p className="py-8 text-center text-xs text-foreground-muted">
                  No expenses recorded this month.
                </p>
              ) : (
                <div className="space-y-4">
                  {data.monthlySpendingByCategory.slice(0, 6).map((cat) => {
                    const pct =
                      data.currentMonthExpensePaise > 0
                        ? Math.min(
                            100,
                            Math.round((cat.totalPaise / data.currentMonthExpensePaise) * 100),
                          )
                        : 0;
                    return (
                      <div key={cat.categoryId} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-medium text-foreground truncate">
                            {cat.categoryName}
                          </span>
                          <span className="shrink-0 flex items-center gap-2">
                            <MoneyDisplay
                              paise={cat.totalPaise}
                              className="text-xs font-semibold"
                            />
                            <span className="font-mono text-[10.5px] text-foreground-muted w-7 text-right">
                              {pct}%
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-none bg-background border border-border">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.5, ease: KAASU_EASE }}
                            className="h-full rounded-none bg-foreground"
                            style={{ opacity: Math.max(0.35, pct / 100 + 0.25) }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </BlurFade>
      </div>
    </div>
  );
}
