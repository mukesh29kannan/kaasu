import * as React from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredCard, EditorialHeading, Kicker, MoneyText, NeoPopButton } from '@/components/CredUI';
import { apiFetch } from '@/lib/api';
import { isLikelyNetworkError, readCachedJson, writeCachedJson } from '@/lib/offline-queue';
import { formatPaise } from '@/lib/paise';
import { FONTS } from '@/theme/tokens';
import type { AnalyticsDTO, UserSettingsDTO } from '@/types/finance';

export default function InsightsScreen() {
  const { colors, copy, refreshCounter, showPaise } = useApp();
  const router = useRouter();
  const [months, setMonths] = React.useState<3 | 6 | 12>(6);
  const [data, setData] = React.useState<AnalyticsDTO | null>(null);
  const [budgetPaise, setBudgetPaise] = React.useState<number | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [displayedMonths, setDisplayedMonths] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [cached, setCached] = React.useState(false);
  const generation = React.useRef(0);

  const load = React.useCallback(
    async (isRefresh = false) => {
      const id = ++generation.current;
      setLoading(true);
      setError(null);
      if (isRefresh) setRefreshing(true);
      try {
        const [aRes, sRes] = await Promise.all([
          apiFetch<AnalyticsDTO>(`/api/analytics?months=${months}`),
          apiFetch<UserSettingsDTO>('/api/settings'),
        ]);
        if (generation.current !== id) return;
        setData(aRes);
        setDisplayedMonths(months);
        setCached(false);
        setBudgetPaise(sRes.monthlyBudgetPaise);
        void writeCachedJson(`analytics_${months}`, aRes);
        void writeCachedJson('settings', sRes);
      } catch (err) {
        if (generation.current !== id) return;
        if (isLikelyNetworkError(err)) {
          const [cachedAnalytics, cachedSettings] = await Promise.all([
            readCachedJson<AnalyticsDTO>(`analytics_${months}`),
            readCachedJson<UserSettingsDTO>('settings'),
          ]);
          if (generation.current !== id) return;
          if (cachedAnalytics) {
            setData(cachedAnalytics);
            setDisplayedMonths(months);
            setCached(true);
            setBudgetPaise(cachedSettings?.monthlyBudgetPaise ?? null);
            return;
          }
        }
        setError(err instanceof Error ? err.message : 'Unable to load insights.');
      } finally {
        if (generation.current === id) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [months],
  );

  React.useEffect(() => {
    void load(false);
    return () => {
      generation.current++;
    };
  }, [load, refreshCounter]);

  const latestMonth = data?.monthlyComparison[data.monthlyComparison.length - 1];
  const currentMonthSpent = latestMonth?.expensePaise ?? 0;
  const budgetPct =
    budgetPaise && budgetPaise > 0 ? Math.round((currentMonthSpent / budgetPaise) * 100) : null;
  const maxBarPaise = React.useMemo(() => {
    if (!data) return 1;
    let max = 1;
    for (const m of data.monthlyComparison) {
      if (m.incomePaise > max) max = m.incomePaise;
      if (m.expensePaise > max) max = m.expensePaise;
    }
    return max;
  }, [data]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable
            onPress={() => router.back()}
            style={{
              width: 36,
              height: 36,
              borderWidth: 1,
              borderColor: colors.borderStrong,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ArrowLeft size={17} color={colors.ink} />
          </Pressable>
          <View>
            <Kicker>CASHFLOW ANALYTICS</Kicker>
            <EditorialHeading size={22}>Insights</EditorialHeading>
          </View>
        </View>

        <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: colors.borderStrong }}>
          {([3, 6, 12] as const).map((m) => {
            const active = months === m;
            return (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityLabel={`Show ${m} months`}
                accessibilityState={{ selected: active }}
                onPress={() => setMonths(m)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  backgroundColor: active ? colors.ink : colors.surface,
                }}
              >
                <Text
                  style={{
                    fontFamily: FONTS.monoBold,
                    fontSize: 10.5,
                    color: active ? colors.bg : colors.inkSecondary,
                  }}
                >
                  {m}M
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading && !data ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={colors.ink} />
        </View>
      ) : !data ? (
        <View style={{ padding: 18, gap: 12 }}>
          <EditorialHeading size={20}>Insights unavailable</EditorialHeading>
          <Text accessibilityRole="alert" style={{ color: colors.inkSecondary }}>
            {error ?? 'No report is available yet.'}
          </Text>
          <NeoPopButton title="Retry" variant="secondary" onPress={() => void load(true)} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 36, gap: 16 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={colors.ink}
            />
          }
        >
          {(error || cached || displayedMonths !== months) && (
            <CredCard style={{ padding: 14, gap: 8 }}>
              <Text accessibilityRole="alert" style={{ color: colors.inkSecondary }}>
                {error ? `Unable to refresh: ${error}. ` : ''}
                {cached ? 'Offline report. ' : ''}
                {displayedMonths !== months
                  ? `Showing ${displayedMonths}-month results while ${months}-month results are unavailable or loading.`
                  : 'Showing last loaded results.'}
              </Text>
              {!loading && (
                <NeoPopButton title="Retry" variant="secondary" onPress={() => void load(true)} />
              )}
            </CredCard>
          )}
          <Text style={{ color: colors.inkSecondary }}>
            {data.period.startDate} – {data.period.endDate}
          </Text>
          {/* 4-Metric Summary Ribbon */}
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <CredCard style={{ flex: 1, padding: 14, gap: 5 }}>
                <Kicker>TOTAL INCOME</Kicker>
                <MoneyText paise={data.totals.incomePaise} tone="income" size={16} />
              </CredCard>
              <CredCard style={{ flex: 1, padding: 14, gap: 5 }}>
                <Kicker>TOTAL EXPENSES</Kicker>
                <MoneyText paise={data.totals.expensePaise} tone="expense" size={16} />
              </CredCard>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <CredCard style={{ flex: 1, padding: 14, gap: 5 }}>
                <Kicker>INCOME LESS EXPENSES</Kicker>
                <MoneyText paise={data.totals.netSavingsPaise} showSign tone="auto" size={16} />
              </CredCard>
              <CredCard style={{ flex: 1, padding: 14, gap: 5 }}>
                <Kicker>EMI OUTFLOW</Kicker>
                <MoneyText paise={data.totals.emiOutflowPaise} tone="warning" size={16} />
              </CredCard>
            </View>
          </View>

          {/* Monthly Budget Meter */}
          {budgetPaise !== null && budgetPaise > 0 && budgetPct !== null && (
            <CredCard accentCorners style={{ padding: 16, gap: 10 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Kicker>MONTHLY BUDGET TRACKER</Kicker>
                <Text
                  style={{
                    fontFamily: FONTS.monoBold,
                    fontSize: 12,
                    color:
                      budgetPct > 100
                        ? colors.danger
                        : budgetPct > 80
                          ? colors.warning
                          : colors.income,
                  }}
                >
                  {budgetPct}%
                </Text>
              </View>
              <View style={{ height: 6, backgroundColor: colors.bgSecondary }}>
                <View
                  style={{
                    height: '100%',
                    width: `${Math.min(100, budgetPct)}%`,
                    backgroundColor:
                      budgetPct > 100
                        ? colors.danger
                        : budgetPct > 80
                          ? colors.warning
                          : colors.income,
                  }}
                />
              </View>
              <Text
                style={{
                  fontFamily: FONTS.sansRegular,
                  fontSize: 12.5,
                  color: colors.inkSecondary,
                }}
              >
                {currentMonthSpent <= budgetPaise
                  ? `${formatPaise(budgetPaise - currentMonthSpent, { showDecimals: showPaise })} ${copy.insights.underBudgetSuffix}`
                  : `${copy.insights.overBudgetPrefix} ${formatPaise(currentMonthSpent - budgetPaise, { showDecimals: showPaise })}.`}
              </Text>
            </CredCard>
          )}

          {/* Month-over-Month Pulse */}
          {data.monthOverMonth && (
            <CredCard accentCorners style={{ padding: 16, gap: 12 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <View>
                  <Kicker>RECORDED MONTHLY COMPARISON</Kicker>
                  <Text
                    style={{
                      fontFamily: FONTS.sansMedium,
                      fontSize: 12,
                      color: colors.inkSecondary,
                      marginTop: 2,
                    }}
                  >
                    {data.monthOverMonth.comparisonThroughDay
                      ? `1–${data.monthOverMonth.comparisonThroughDay} `
                      : ''}
                    {data.monthOverMonth.currentMonthLabel} vs{' '}
                    {data.monthOverMonth.previousComparisonThroughDay
                      ? `1–${data.monthOverMonth.previousComparisonThroughDay} `
                      : ''}
                    {data.monthOverMonth.previousMonthLabel}
                  </Text>
                </View>
                <Text
                  style={{
                    fontFamily: FONTS.monoBold,
                    fontSize: 10.5,
                    color:
                      data.monthOverMonth.expenseDeltaPercent === null
                        ? colors.inkMuted
                        : data.monthOverMonth.expenseDeltaPaise <= 0
                          ? colors.income
                          : colors.expense,
                  }}
                >
                  {data.monthOverMonth.expenseDeltaPercent === null
                    ? 'NO PRIOR SPEND'
                    : `${data.monthOverMonth.expenseDeltaPaise <= 0 ? '↓' : '↑'} ${Math.abs(data.monthOverMonth.expenseDeltaPercent)}% SPEND`}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.bg,
                    padding: 10,
                    gap: 3,
                  }}
                >
                  <Kicker>EXPENSES</Kicker>
                  <MoneyText paise={data.monthOverMonth.currentExpensePaise} size={13} />
                  <Text
                    style={{ fontFamily: FONTS.monoMedium, fontSize: 10, color: colors.inkMuted }}
                  >
                    {data.monthOverMonth.expenseDeltaPaise >= 0 ? '+' : '-'}
                    {formatPaise(Math.abs(data.monthOverMonth.expenseDeltaPaise), {
                      showDecimals: false,
                    })}
                  </Text>
                </View>
                <View
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.bg,
                    padding: 10,
                    gap: 3,
                  }}
                >
                  <Kicker>INCOME</Kicker>
                  <MoneyText
                    paise={data.monthOverMonth.currentIncomePaise}
                    tone="income"
                    size={13}
                  />
                  <Text
                    style={{ fontFamily: FONTS.monoMedium, fontSize: 10, color: colors.inkMuted }}
                  >
                    {data.monthOverMonth.incomeDeltaPaise >= 0 ? '+' : '-'}
                    {formatPaise(Math.abs(data.monthOverMonth.incomeDeltaPaise), {
                      showDecimals: false,
                    })}
                  </Text>
                </View>
              </View>

              {data.monthOverMonth.topCategorySpike && (
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTopWidth: 1,
                    borderTopColor: colors.divider,
                    paddingTop: 10,
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Kicker>TOP CATEGORY SPIKE</Kicker>
                    <Text
                      style={{
                        fontFamily: FONTS.sansSemiBold,
                        fontSize: 13,
                        color: colors.ink,
                        marginTop: 2,
                      }}
                    >
                      {data.monthOverMonth.topCategorySpike.categoryName}
                    </Text>
                  </View>
                  <MoneyText
                    paise={data.monthOverMonth.topCategorySpike.deltaPaise}
                    tone="expense"
                    showSign
                    size={13}
                  />
                </View>
              )}
            </CredCard>
          )}

          {data.cashCommitments && (
            <CredCard style={{ padding: 16, gap: 10 }}>
              <Kicker>CASH AFTER RECORDED COMMITMENTS</Kicker>
              <Text style={{ color: colors.inkSecondary, fontSize: 12 }}>
                Through this month, including past-due dates
              </Text>
              <MoneyText paise={data.cashCommitments.afterRecordedPaise} size={24} />
              {(
                [
                  ['Recorded cash', data.cashCommitments.cashPaise],
                  ['Card statements', data.cashCommitments.cardStatementsPaise],
                  ['Installments', data.cashCommitments.installmentsPaise],
                  ['Dated personal repayments', data.cashCommitments.personalRepaymentsPaise],
                ] as const
              ).map(([label, paise]) => (
                <View
                  key={label}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}
                >
                  <Text style={{ color: colors.inkSecondary, flex: 1 }}>{label}</Text>
                  <MoneyText paise={paise} />
                </View>
              ))}
              {data.cashCommitments.cardsToVerify > 0 && (
                <Text style={{ color: colors.warning }}>
                  {data.cashCommitments.cardsToVerify} card statement(s) missing or changed. Verify
                  before making plans.
                </Text>
              )}
              <Text style={{ color: colors.inkSecondary, fontSize: 12 }}>
                Not a prediction or spendable amount. Future income, spending, unrecorded bills and
                undated debts are not included.
              </Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/commitments')}>
                <Text style={{ color: colors.ink, textDecorationLine: 'underline' }}>
                  Review commitments
                </Text>
              </Pressable>
            </CredCard>
          )}
          {data.weeklyReview && (
            <CredCard style={{ padding: 16, gap: 10 }}>
              <Kicker>LAST 7 DAYS</Kicker>
              <Text style={{ color: colors.inkSecondary, fontSize: 12 }}>
                {data.weeklyReview.startDate} – {data.weeklyReview.endDate}
              </Text>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Kicker>INCOME</Kicker>
                  <MoneyText paise={data.weeklyReview.incomePaise} />
                </View>
                <View style={{ flex: 1 }}>
                  <Kicker>EXPENSES</Kicker>
                  <MoneyText paise={data.weeklyReview.expensePaise} />
                </View>
              </View>
              <Text style={{ color: colors.inkSecondary, fontSize: 12 }}>
                {data.weeklyReview.entryCount} ledger entries. Review any missing or incorrect
                entries.
              </Text>
            </CredCard>
          )}
          {/* Native Monthly Income vs Expense Bar Chart */}
          <CredCard style={{ padding: 16, gap: 14 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Kicker>MONTHLY CASHFLOW ({months}M)</Kicker>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 8, height: 8, backgroundColor: colors.income }} />
                  <Kicker>IN</Kicker>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 8, height: 8, backgroundColor: colors.expense }} />
                  <Kicker>OUT</Kicker>
                </View>
              </View>
            </View>

            <View style={{ gap: 12 }}>
              {data.monthlyComparison.map((m) => {
                const inPct = Math.max(2, Math.round((m.incomePaise / maxBarPaise) * 100));
                const outPct = Math.max(2, Math.round((m.expensePaise / maxBarPaise) * 100));
                return (
                  <View key={m.monthKey} style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontFamily: FONTS.monoBold, fontSize: 11, color: colors.ink }}>
                        {m.label}
                      </Text>
                      <Text
                        style={{
                          fontFamily: FONTS.monoMedium,
                          fontSize: 10.5,
                          color: colors.inkSecondary,
                        }}
                      >
                        +{formatPaise(m.incomePaise, { showDecimals: false })} / -
                        {formatPaise(m.expensePaise, { showDecimals: false })}
                      </Text>
                    </View>
                    <View style={{ gap: 3 }}>
                      <View style={{ height: 6, backgroundColor: colors.bgSecondary }}>
                        <View
                          style={{
                            height: '100%',
                            width: `${m.incomePaise > 0 ? inPct : 0}%`,
                            backgroundColor: colors.income,
                          }}
                        />
                      </View>
                      <View style={{ height: 6, backgroundColor: colors.bgSecondary }}>
                        <View
                          style={{
                            height: '100%',
                            width: `${m.expensePaise > 0 ? outPct : 0}%`,
                            backgroundColor: colors.expense,
                          }}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </CredCard>

          {/* Category Expense Breakdown */}
          <CredCard style={{ padding: 16, gap: 12 }}>
            <Kicker>EXPENSE BREAKDOWN BY CATEGORY</Kicker>
            {data.expenseByCategory.length === 0 ? (
              <Text
                style={{ fontFamily: FONTS.sansRegular, fontSize: 13, color: colors.inkSecondary }}
              >
                No categorized expenses recorded in this period.
              </Text>
            ) : (
              data.expenseByCategory.map((cat) => (
                <View key={cat.categoryId} style={{ gap: 5 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Text
                      style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: colors.ink }}
                    >
                      {cat.categoryName}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <MoneyText paise={cat.totalPaise} size={13} />
                      <Kicker>{Math.round(cat.percentage)}%</Kicker>
                    </View>
                  </View>
                  <View style={{ height: 5, backgroundColor: colors.bgSecondary }}>
                    <View
                      style={{
                        height: '100%',
                        width: `${Math.min(100, Math.max(2, Math.round(cat.percentage)))}%`,
                        backgroundColor: colors.ink,
                      }}
                    />
                  </View>
                </View>
              ))
            )}
          </CredCard>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
