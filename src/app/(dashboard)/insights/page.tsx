'use client';

import { PageIntro } from '@/components/ui/page-intro';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import * as React from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState, ErrorState, StatCardSkeleton } from '@/components/ui/states';
import { RadialGauge } from '@/components/animata/radial-gauge';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';
import { apiFetch, readCachedGet } from '@/lib/api/client';
import { formatPaise, formatPaiseCompact } from '@/lib/money/paise';
import { formatDateIN } from '@/lib/utils/date';
import type { AnalyticsDTO } from '@/services/analytics.service';
import type { UserSettingsDTO } from '@/services/settings.service';
import type { DashboardSummaryDTO } from '@/types/finance';

const CHART_PALETTE = [
  'hsl(var(--chart-1))',
  'hsl(var(--chart-2))',
  'hsl(var(--chart-3))',
  'hsl(var(--chart-4))',
  'hsl(var(--chart-5))',
  'hsl(var(--chart-6))',
];

interface CategoryTooltipEntry {
  name?: string;
  value?: number;
  payload?: {
    categoryName?: string;
    totalPaise?: number;
    percentage?: number;
    fill?: string;
  };
}

function CategoryPieTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CategoryTooltipEntry[];
}) {
  const item = payload?.[0];
  if (!active || !item) return null;
  const entry = item.payload;
  const label = entry?.categoryName ?? item.name ?? '';
  const amountPaise = Number(entry?.totalPaise ?? item.value ?? 0);
  const percentage = entry?.percentage;
  const swatchColor = entry?.fill;

  return (
    <div
      className="border border-border-strong bg-surface px-3 py-2 text-xs text-foreground"
      style={{ boxShadow: '3px 3px 0 0 hsl(var(--neopop-plinth-subtle))' }}
    >
      <div className="flex items-center gap-2">
        {swatchColor && (
          <span
            className="h-2 w-2 shrink-0 rounded-none"
            style={{ backgroundColor: swatchColor }}
          />
        )}
        <span className="font-medium text-foreground">{label}</span>
      </div>
      <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
        <span className="font-mono font-semibold text-foreground">{formatPaise(amountPaise)}</span>
        {typeof percentage === 'number' && (
          <span className="font-mono text-[11px] text-foreground-muted">({percentage}%)</span>
        )}
      </div>
    </div>
  );
}

export default function InsightsPage() {
  const { refreshCounter } = useQuickActions();
  const { copy } = useKaasuVibe();
  const [months, setMonths] = React.useState<number>(6);
  const cachedAnalytics = readCachedGet<AnalyticsDTO>(`/api/analytics?months=${months}`) ?? null;
  const cachedSettings = readCachedGet<UserSettingsDTO>('/api/settings') ?? null;
  const cachedDash = readCachedGet<DashboardSummaryDTO>('/api/dashboard') ?? null;
  const [data, setData] = React.useState<AnalyticsDTO | null>(cachedAnalytics);
  const [displayedMonths, setDisplayedMonths] = React.useState(months);
  const [settings, setSettings] = React.useState<UserSettingsDTO | null>(cachedSettings);
  const [currentMonthExpensePaise, setCurrentMonthExpensePaise] = React.useState<number | null>(
    cachedDash?.currentMonthExpensePaise ?? null,
  );
  const [loading, setLoading] = React.useState(!cachedAnalytics);
  const [error, setError] = React.useState<string | null>(null);

  // Load budget & current-month expense independently of the 3M/6M/12M selector
  const beginLoadContext = useRequestGate();
  const loadContext = React.useCallback(async () => {
    const isCurrent = beginLoadContext();
    const [userSettings, dash] = await Promise.all([
      apiFetch<UserSettingsDTO>('/api/settings').catch(() => null),
      apiFetch<DashboardSummaryDTO>('/api/dashboard').catch(() => null),
    ]);
    if (!isCurrent()) return;
    if (userSettings) setSettings(userSettings);
    if (dash) setCurrentMonthExpensePaise(dash.currentMonthExpensePaise);
  }, [beginLoadContext]);

  React.useEffect(() => {
    void loadContext();
  }, [loadContext, refreshCounter]);

  const beginloadAnalytics = useRequestGate();
  const loadAnalytics = React.useCallback(async () => {
    const isCurrent = beginloadAnalytics();
    const cached = readCachedGet<AnalyticsDTO>(`/api/analytics?months=${months}`);
    if (cached) {
      setData(cached);
      setDisplayedMonths(months);
    }
    setLoading(true);
    setError(null);
    try {
      const report = await apiFetch<AnalyticsDTO>(`/api/analytics?months=${months}`);
      if (!isCurrent()) return;
      setData(report);
      setDisplayedMonths(months);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : 'Failed to load insights');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginloadAnalytics, months]);

  React.useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics, refreshCounter]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return <ErrorState message={error || 'Analytics unavailable'} onRetry={loadAnalytics} />;
  }

  const hasCashflowData = data.monthlyComparison.some(
    (m) => m.incomePaise > 0 || m.expensePaise > 0,
  );

  const savingsRatePct =
    data.totals.incomePaise > 0
      ? Math.max(
          0,
          Math.min(100, Math.round((data.totals.netSavingsPaise / data.totals.incomePaise) * 100)),
        )
      : null;

  const budgetPaise = settings?.monthlyBudgetPaise ?? null;
  const budgetUsedPct =
    budgetPaise && budgetPaise > 0 && currentMonthExpensePaise !== null
      ? Math.min(100, Math.round((currentMonthExpensePaise / budgetPaise) * 100))
      : 0;
  const isOverBudget = Boolean(
    budgetPaise &&
    budgetPaise > 0 &&
    currentMonthExpensePaise !== null &&
    currentMonthExpensePaise > budgetPaise,
  );

  return (
    <div className="space-y-5 sm:space-y-6" aria-busy={loading}>
      {/* Header & Period Switcher */}
      <PageIntro className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="page-heading">Financial Insights</h1>
          <p className="editorial-eyebrow tabular-nums">
            {data.period.startDate} – {data.period.endDate}
          </p>
        </div>

        <div
          role="group"
          aria-label="Analytics time range"
          className="inline-flex rounded-lg border border-border bg-surface p-0.5 self-start sm:self-auto"
        >
          {[3, 6, 12].map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={months === m}
              onClick={() => setMonths(m)}
              className={`h-8 rounded-md px-3 text-sm tabular-nums font-medium transition-all ${
                months === m
                  ? 'bg-foreground text-background'
                  : 'text-foreground-secondary hover:text-foreground'
              }`}
            >
              {m}M
            </button>
          ))}
        </div>
      </PageIntro>
      {displayedMonths !== months && (
        <p role="status" className="text-sm text-foreground-secondary">
          {loading
            ? `Loading ${months}-month report. Showing ${displayedMonths}-month results.`
            : `Showing ${displayedMonths}-month results.`}
        </p>
      )}
      {error && (
        <ErrorState title="Could not refresh analytics" message={error} onRetry={loadAnalytics} />
      )}

      {/* Unified Executive Metric Ribbon */}
      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-divider">
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Total Income</p>
            <MoneyDisplay
              paise={data.totals.incomePaise}
              tone={data.totals.incomePaise > 0 ? 'income' : 'muted'}
              className="mt-1.5 block text-xl sm:text-2xl font-semibold"
            />
            <p className="text-xs text-foreground-secondary mt-1">
              {displayedMonths}-month inflows
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Total Expenses</p>
            <MoneyDisplay
              paise={data.totals.expensePaise}
              className="mt-1.5 block text-xl sm:text-2xl font-semibold"
            />
            <p className="text-xs text-foreground-secondary mt-1">
              {displayedMonths}-month outflows
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Net Savings</p>
            <MoneyDisplay
              paise={data.totals.netSavingsPaise}
              tone="auto"
              showSign
              className="mt-1.5 block text-xl sm:text-2xl font-semibold"
            />
            <p className="text-xs text-foreground-secondary mt-1">
              {savingsRatePct === null
                ? 'No income recorded'
                : data.totals.netSavingsPaise < 0
                  ? 'Expenses exceed income'
                  : `${savingsRatePct}% retention`}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">EMI Outflows</p>
            <MoneyDisplay
              paise={data.totals.emiOutflowPaise}
              tone={data.totals.emiOutflowPaise > 0 ? 'warning' : 'muted'}
              className="mt-1.5 block text-xl sm:text-2xl font-semibold"
            />
            <p className="text-xs text-foreground-secondary mt-1">
              {data.loanOverview.activeLoanCount} active loan
              {data.loanOverview.activeLoanCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>
      </Card>

      {/* Monthly budget & Net savings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Monthly budget</CardTitle>
              <p className="text-xs text-foreground-muted mt-0.5">Current month</p>
            </div>
            <Link href="/settings" className="text-xs font-medium text-primary hover:underline">
              {budgetPaise ? 'Adjust target' : 'Set target'}
            </Link>
          </CardHeader>
          <CardContent>
            {!settings || currentMonthExpensePaise === null ? (
              <p role="status" className="text-sm text-foreground-secondary">
                Budget and current-month spending data are not available yet.
              </p>
            ) : !budgetPaise ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2">
                <p className="text-xs text-foreground-secondary leading-relaxed max-w-xs">
                  Set a monthly spending limit in Settings to track your budget progress.
                </p>
                <Button asChild size="sm" variant="secondary">
                  <Link href="/settings">Configure Budget</Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <MoneyDisplay
                      paise={currentMonthExpensePaise}
                      tone={isOverBudget ? 'expense' : 'default'}
                      className="text-2xl font-semibold"
                    />
                    <span className="text-xs text-foreground-muted ml-2">
                      of{' '}
                      <MoneyDisplay
                        paise={budgetPaise}
                        className="text-xs font-medium text-foreground-muted"
                      />
                    </span>
                  </div>
                  <Badge variant={isOverBudget ? 'danger' : 'default'}>
                    {isOverBudget ? 'Over Budget' : `${budgetUsedPct}% Used`}
                  </Badge>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-none bg-background border border-border">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${budgetUsedPct}%` }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    className={`h-full rounded-none ${isOverBudget ? 'bg-danger' : 'bg-foreground'}`}
                  />
                </div>

                <p className="text-xs text-foreground-secondary">
                  {isOverBudget ? (
                    <>
                      {copy.insights.overBudgetPrefix}{' '}
                      <MoneyDisplay
                        paise={currentMonthExpensePaise - budgetPaise}
                        tone="expense"
                        className="text-xs font-medium"
                      />{' '}
                      {copy.insights.overBudgetSuffix}
                    </>
                  ) : (
                    <>
                      <MoneyDisplay
                        paise={budgetPaise - currentMonthExpensePaise}
                        className="text-xs font-medium text-foreground"
                      />{' '}
                      {copy.insights.underBudgetSuffix}
                    </>
                  )}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Net savings</CardTitle>
              <p className="text-xs text-foreground-muted mt-0.5">
                {displayedMonths}-month retention
              </p>
            </div>
            <Badge variant={data.totals.netSavingsPaise >= 0 ? 'success' : 'danger'}>
              {data.totals.netSavingsPaise >= 0 ? 'Positive' : 'Deficit'}
            </Badge>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-6">
            <div className="space-y-2">
              <MoneyDisplay
                paise={data.totals.netSavingsPaise}
                showSign
                tone={data.totals.netSavingsPaise >= 0 ? 'income' : 'expense'}
                className="text-2xl font-semibold block"
              />
              <p className="text-xs text-foreground-secondary leading-relaxed max-w-xs">
                Net difference between income and expenses over the displayed {displayedMonths}
                -month period.
              </p>
            </div>
            <RadialGauge
              percent={savingsRatePct ?? 0}
              size={84}
              strokeWidth={6}
              color="hsl(var(--primary))"
              label={
                savingsRatePct === null || data.totals.netSavingsPaise < 0
                  ? '—'
                  : `${savingsRatePct}%`
              }
              sublabel={
                savingsRatePct === null
                  ? 'NO INCOME'
                  : data.totals.netSavingsPaise < 0
                    ? 'DEFICIT'
                    : 'SAVED'
              }
            />
          </CardContent>
        </Card>
      </div>

      {/* Month-over-Month & Cashflow Forecast */}
      {data.monthOverMonth && data.cashflowForecast && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Month-over-Month</CardTitle>
                <p className="text-xs text-foreground-muted mt-0.5">
                  {data.monthOverMonth.currentMonthLabel} vs{' '}
                  {data.monthOverMonth.previousMonthLabel}
                </p>
              </div>
              <Badge
                variant={
                  data.monthOverMonth.expenseDeltaPercent === null
                    ? 'mono'
                    : data.monthOverMonth.expenseDeltaPaise <= 0
                      ? 'success'
                      : 'danger'
                }
              >
                {data.monthOverMonth.expenseDeltaPercent === null
                  ? 'First Active Month'
                  : `${data.monthOverMonth.expenseDeltaPaise <= 0 ? '↓' : '↑'} ${Math.abs(data.monthOverMonth.expenseDeltaPercent)}% Spend`}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="border border-border bg-background-secondary/45 p-3">
                  <p className="editorial-eyebrow">Expenses</p>
                  <MoneyDisplay
                    paise={data.monthOverMonth.currentExpensePaise}
                    className="mt-1 block text-sm font-semibold"
                  />
                  <p className="mt-1 font-mono text-[10.5px] tabular-nums text-foreground-muted">
                    {data.monthOverMonth.expenseDeltaPaise === 0
                      ? 'Flat'
                      : `${data.monthOverMonth.expenseDeltaPaise > 0 ? '+' : '-'}${formatPaiseCompact(Math.abs(data.monthOverMonth.expenseDeltaPaise))}`}
                  </p>
                </div>
                <div className="border border-border bg-background-secondary/45 p-3">
                  <p className="editorial-eyebrow">Income</p>
                  <MoneyDisplay
                    paise={data.monthOverMonth.currentIncomePaise}
                    tone={data.monthOverMonth.currentIncomePaise > 0 ? 'income' : 'muted'}
                    className="mt-1 block text-sm font-semibold"
                  />
                  <p className="mt-1 font-mono text-[10.5px] tabular-nums text-foreground-muted">
                    {data.monthOverMonth.incomeDeltaPaise === 0
                      ? 'Flat'
                      : `${data.monthOverMonth.incomeDeltaPaise > 0 ? '+' : '-'}${formatPaiseCompact(Math.abs(data.monthOverMonth.incomeDeltaPaise))}`}
                  </p>
                </div>
                <div className="border border-border bg-background-secondary/45 p-3">
                  <p className="editorial-eyebrow">Net</p>
                  <MoneyDisplay
                    paise={data.monthOverMonth.currentNetPaise}
                    tone="auto"
                    showSign
                    className="mt-1 block text-sm font-semibold"
                  />
                  <p className="mt-1 font-mono text-[10.5px] tabular-nums text-foreground-muted">
                    Prev {data.monthOverMonth.previousNetPaise >= 0 ? '+' : '-'}
                    {formatPaiseCompact(Math.abs(data.monthOverMonth.previousNetPaise))}
                  </p>
                </div>
              </div>

              {data.monthOverMonth.topCategorySpike ? (
                <div className="flex items-center justify-between gap-3 border border-border bg-background px-3.5 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-foreground-muted">
                      Top Category Increase
                    </p>
                    <p className="font-medium text-foreground truncate mt-0.5">
                      {data.monthOverMonth.topCategorySpike.categoryName}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <MoneyDisplay
                      paise={data.monthOverMonth.topCategorySpike.deltaPaise}
                      tone="expense"
                      showSign
                      className="text-xs font-semibold block"
                    />
                    <span className="font-mono text-[10px] text-foreground-muted">
                      {data.monthOverMonth.topCategorySpike.deltaPercent !== null
                        ? `+${data.monthOverMonth.topCategorySpike.deltaPercent}% vs ${data.monthOverMonth.previousMonthLabel}`
                        : `New in ${data.monthOverMonth.currentMonthLabel}`}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-foreground-muted">
                  No category spending increases compared to{' '}
                  {data.monthOverMonth.previousMonthLabel}.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Cashflow Forecast</CardTitle>
                <p className="text-xs text-foreground-muted mt-0.5">
                  Day {data.cashflowForecast.daysElapsed} of {data.cashflowForecast.daysInMonth} ·{' '}
                  {data.cashflowForecast.daysRemaining}d remaining
                </p>
              </div>
              <Badge
                variant={
                  data.cashflowForecast.projectedMonthEndBalancePaise < 0 ? 'danger' : 'success'
                }
              >
                {data.cashflowForecast.projectedMonthEndBalancePaise < 0
                  ? 'Projected Deficit'
                  : 'On Track'}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="editorial-eyebrow">Projected Month-End Liquid</p>
                  <MoneyDisplay
                    paise={data.cashflowForecast.projectedMonthEndBalancePaise}
                    tone={
                      data.cashflowForecast.projectedMonthEndBalancePaise < 0 ? 'expense' : 'income'
                    }
                    className="mt-1 block text-2xl font-semibold"
                  />
                </div>
                <div className="text-right">
                  <p className="editorial-eyebrow">Avg Daily Burn</p>
                  <MoneyDisplay
                    paise={data.cashflowForecast.averageDailySpendPaise}
                    className="mt-1 block text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="h-1.5 w-full overflow-hidden bg-background border border-border">
                <div
                  className="h-full bg-foreground"
                  style={{
                    width: `${Math.min(100, Math.round((data.cashflowForecast.daysElapsed / Math.max(1, data.cashflowForecast.daysInMonth)) * 100))}%`,
                  }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="border border-border bg-background-secondary/45 p-2.5">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-foreground-muted">
                    Est. Rest Spend
                  </p>
                  <MoneyDisplay
                    paise={data.cashflowForecast.projectedRemainingSpendPaise}
                    className="mt-1 block text-xs font-semibold"
                  />
                </div>
                <div className="border border-border bg-background-secondary/45 p-2.5">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-foreground-muted">
                    EMIs Due
                  </p>
                  <MoneyDisplay
                    paise={data.cashflowForecast.upcomingEmisThisMonthPaise}
                    tone={
                      data.cashflowForecast.upcomingEmisThisMonthPaise > 0 ? 'warning' : 'muted'
                    }
                    className="mt-1 block text-xs font-semibold"
                  />
                </div>
                <div className="border border-border bg-background-secondary/45 p-2.5">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-foreground-muted">
                    Card Dues
                  </p>
                  <MoneyDisplay
                    paise={data.cashflowForecast.cardBillDuePaise}
                    tone={data.cashflowForecast.cardBillDuePaise > 0 ? 'warning' : 'muted'}
                    className="mt-1 block text-xs font-semibold"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Monthly Comparison Chart */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Income vs Expenses</CardTitle>
            <p className="text-xs text-foreground-muted mt-0.5">Monthly comparison</p>
          </div>
          <div className="flex items-center gap-4 font-mono text-[10.5px] uppercase tracking-[0.14em] text-foreground-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-none bg-foreground" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-none bg-chart-2" />
              Expenses
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {!hasCashflowData ? (
            <EmptyState
              icon={<BarChart3 className="h-5 w-5" />}
              code="No Data Yet"
              title="No cash flow records in this period"
              description="Record income or expenses to see your monthly comparisons here."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.monthlyComparison}
                  margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
                  barGap={8}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="hsl(var(--border))"
                    strokeOpacity={0.65}
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'hsl(var(--foreground-muted))', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) => formatPaiseCompact(v)}
                    tick={{ fill: 'hsl(var(--foreground-muted))', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
                  />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--foreground) / 0.04)' }}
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
                    maxBarSize={28}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="expensePaise"
                    name="expensePaise"
                    fill="hsl(var(--chart-2))"
                    radius={[0, 0, 0, 0]}
                    maxBarSize={28}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Category Breakdown + Daily Spending */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle>Spending by category</CardTitle>
            <Badge variant="mono">{data.expenseByCategory.length} Categories</Badge>
          </CardHeader>
          <CardContent>
            {data.expenseByCategory.length === 0 ? (
              <p className="py-12 text-center text-xs text-foreground-muted">
                No expenses recorded in this period.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.expenseByCategory}
                        dataKey="totalPaise"
                        nameKey="categoryName"
                        innerRadius={56}
                        outerRadius={84}
                        paddingAngle={3}
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {data.expenseByCategory.map((entry, idx) => (
                          <Cell
                            key={entry.categoryId}
                            aria-label={`${entry.categoryName}: ${formatPaise(entry.totalPaise)}, ${entry.percentage}% of expenses`}
                            fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<CategoryPieTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
                  {data.expenseByCategory.map((cat, idx) => (
                    <div
                      key={cat.categoryId}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{
                            backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length],
                          }}
                        />
                        <span className="truncate font-medium">{cat.categoryName}</span>
                      </span>
                      <span className="shrink-0 flex items-center gap-1.5 text-xs">
                        <MoneyDisplay paise={cat.totalPaise} className="text-xs font-medium" />
                        <span className="tabular-nums text-xs text-foreground-muted">
                          ({cat.percentage}%)
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Daily Spending Trend</CardTitle>
            <Badge variant="mono">IST</Badge>
          </CardHeader>
          <CardContent>
            {data.dailySpending.length === 0 ? (
              <p className="py-12 text-center text-xs text-foreground-muted">
                No daily expense data in this period.
              </p>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.dailySpending}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="kaasuSpendingArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      vertical={false}
                      stroke="hsl(var(--border))"
                      strokeOpacity={0.65}
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: 'hsl(var(--foreground-muted))', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) => formatPaiseCompact(v)}
                      tick={{ fill: 'hsl(var(--foreground-muted))', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={58}
                    />
                    <Tooltip
                      formatter={(value: number) => [formatPaise(Number(value)), 'Spent']}
                      contentStyle={{
                        backgroundColor: 'hsl(var(--surface))',
                        borderColor: 'hsl(var(--border-strong))',
                        borderRadius: '0px',
                        fontSize: '12px',
                        color: 'hsl(var(--foreground))',
                      }}
                      itemStyle={{ color: 'hsl(var(--foreground))' }}
                      labelStyle={{ color: 'hsl(var(--foreground-muted))' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalPaise"
                      stroke="hsl(var(--primary))"
                      fill="url(#kaasuSpendingArea)"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Split: Non-Offset Receivables vs Payables + Largest Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle>Lending vs Borrowing</CardTitle>
            <Badge variant="mono">Tracked Separately</Badge>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-border bg-background-secondary/55 p-4">
              <p className="editorial-eyebrow">Receivables</p>
              <MoneyDisplay
                paise={data.lendingVsBorrowing.outstandingReceivablesPaise}
                tone={data.lendingVsBorrowing.outstandingReceivablesPaise > 0 ? 'info' : 'muted'}
                className="mt-1.5 block text-lg font-semibold"
              />
              <p className="text-xs text-foreground-secondary mt-1">
                Lent:{' '}
                <MoneyDisplay
                  paise={data.lendingVsBorrowing.totalLentPaise}
                  className="text-[11px] font-medium text-foreground-muted"
                />
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background-secondary/55 p-4">
              <p className="editorial-eyebrow">Payables</p>
              <MoneyDisplay
                paise={data.lendingVsBorrowing.outstandingPayablesPaise}
                tone={data.lendingVsBorrowing.outstandingPayablesPaise > 0 ? 'expense' : 'muted'}
                className="mt-1.5 block text-lg font-semibold"
              />
              <p className="text-xs text-foreground-secondary mt-1">
                Borrowed:{' '}
                <MoneyDisplay
                  paise={data.lendingVsBorrowing.totalBorrowedPaise}
                  className="text-[11px] font-medium text-foreground-muted"
                />
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Largest Expenses</CardTitle>
            <Badge variant="mono">Top {data.largestExpenses.length}</Badge>
          </CardHeader>
          <CardContent>
            {data.largestExpenses.length === 0 ? (
              <p className="py-6 text-center text-xs text-foreground-muted">
                No expenses recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-divider">
                {data.largestExpenses.map((e) => (
                  <div key={e.id} className="flex items-center justify-between py-3 text-xs">
                    <div className="min-w-0 pr-3">
                      <p className="font-medium text-foreground truncate">{e.description}</p>
                      <p className="font-mono text-[10px] text-foreground-muted mt-0.5">
                        {formatDateIN(e.date)} · {e.categoryName}
                      </p>
                    </div>
                    <MoneyDisplay paise={e.amountPaise} className="font-semibold shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
