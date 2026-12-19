import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import {
  CredCard,
  EditorialHeading,
  Kicker,
  MoneyText,
} from '@/components/CredUI';
import { apiFetch } from '@/lib/api';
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

  const load = React.useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const [aRes, sRes] = await Promise.all([
          apiFetch<AnalyticsDTO>(`/api/analytics?months=${months}`),
          apiFetch<UserSettingsDTO>('/api/settings'),
        ]);
        setData(aRes);
        setBudgetPaise(sRes.monthlyBudgetPaise);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [months],
  );

  React.useEffect(() => {
    void load(false);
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
      ) : !data ? null : (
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
                <Kicker>NET SAVINGS</Kicker>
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
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Kicker>MONTHLY BUDGET TRACKER</Kicker>
                <Text
                  style={{
                    fontFamily: FONTS.monoBold,
                    fontSize: 12,
                    color: budgetPct > 100 ? colors.danger : budgetPct > 80 ? colors.warning : colors.income,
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
                      budgetPct > 100 ? colors.danger : budgetPct > 80 ? colors.warning : colors.income,
                  }}
                />
              </View>
              <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 12.5, color: colors.inkSecondary }}>
                {currentMonthSpent <= budgetPaise
                  ? `${formatPaise(budgetPaise - currentMonthSpent, { showDecimals: showPaise })} ${copy.insights.underBudgetSuffix}`
                  : `${copy.insights.overBudgetPrefix} ${formatPaise(currentMonthSpent - budgetPaise, { showDecimals: showPaise })}.`}
              </Text>
            </CredCard>
          )}

          {/* Native Monthly Income vs Expense Bar Chart */}
          <CredCard style={{ padding: 16, gap: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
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
                      <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 10.5, color: colors.inkSecondary }}>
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
              <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 13, color: colors.inkSecondary }}>
                No categorized expenses recorded in this period.
              </Text>
            ) : (
              data.expenseByCategory.map((cat) => (
                <View key={cat.categoryId} style={{ gap: 5 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: colors.ink }}>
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
