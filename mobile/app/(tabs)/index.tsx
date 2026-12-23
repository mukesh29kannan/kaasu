import * as React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  HandCoins,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import {
  CredBadge,
  CredCard,
  EditorialHeading,
  Kicker,
  MoneyText,
  NeoPopButton,
} from '@/components/CredUI';
import { TransactionItem } from '@/components/TransactionItem';
import { OfflineQueueBanner } from '@/components/OfflineQueueBanner';
import { CommitmentsList } from '@/components/CommitmentsList';
import { TenDayReminderBanner } from '@/components/TenDayReminderBanner';
import { apiFetch } from '@/lib/api';
import { isLikelyNetworkError, readCachedJson, writeCachedJson } from '@/lib/offline-queue';
import {
  calculateCreditCardSummary,
  formatDateIN,
  formatPaise,
  getCreditCardOutstandingPaise,
  getIstHour,
  getNextCardDueInfo,
} from '@/lib/paise';
import { getGreeting } from '@/lib/tanglish';
import { syncDashboardToWidget } from '@/lib/widget-sync';
import { FONTS } from '@/theme/tokens';
import type { DashboardSummaryDTO } from '@/types/finance';

export default function HomeScreen() {
  const { user, colors, theme, toggleTheme, vibe, copy, showPaise, refreshCounter, openModal } =
    useApp();
  const router = useRouter();
  const [data, setData] = React.useState<DashboardSummaryDTO | null>(null);
  const privacyKey = user?.id ? `kaasu.home-privacy.${user.id}` : null;
  const [privacy, setPrivacy] = React.useState<{ key: string; hidden: boolean } | null>(null);
  const privacyReady = !!privacyKey && privacy?.key === privacyKey;
  const privateHome = privacyReady && privacy.hidden;
  React.useEffect(() => {
    let active = true;
    if (privacyKey) {
      AsyncStorage.getItem(privacyKey).then(
        (value) => {
          if (active) setPrivacy({ key: privacyKey, hidden: value === 'hidden' });
        },
        () => {
          if (active) setPrivacy({ key: privacyKey, hidden: false });
        },
      );
    }
    return () => {
      active = false;
    };
  }, [privacyKey]);
  function changePrivacy(hidden: boolean) {
    if (!privacyKey) return;
    setPrivacy({ key: privacyKey, hidden });
    void AsyncStorage.setItem(privacyKey, hidden ? 'hidden' : 'visible').catch(() => {});
  }
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [showingCached, setShowingCached] = React.useState(false);
  const generation = React.useRef(0);

  const load = React.useCallback(
    async (isRefresh = false) => {
      const id = ++generation.current;
      if (isRefresh) setRefreshing(true);
      setError(null);
      try {
        const summary = await apiFetch<DashboardSummaryDTO>('/api/dashboard');
        if (id !== generation.current) return;
        setData(summary);
        setShowingCached(false);
        void writeCachedJson('dashboard', summary);
        void syncDashboardToWidget(summary, showPaise);
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          const cached = await readCachedJson<DashboardSummaryDTO>('dashboard');
          if (id !== generation.current) return;
          if (cached) {
            setData(cached);
            setShowingCached(true);
            return;
          }
        }
        if (id === generation.current)
          setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      } finally {
        if (id === generation.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [showPaise],
  );

  React.useEffect(() => {
    void load(false);
    return () => {
      generation.current++;
    };
  }, [load, refreshCounter]);

  const firstName = user?.name?.split(' ')[0] || 'Member';
  const greeting = getGreeting(vibe, getIstHour());
  const netMonthPaise = data ? data.currentMonthIncomePaise - data.currentMonthExpensePaise : 0;
  const liquidAccounts = React.useMemo(
    () =>
      (data?.accounts ?? []).filter(
        (a) => !a.isArchived && a.type !== 'credit_card' && a.type !== 'investment',
      ),
    [data],
  );
  const creditCards = React.useMemo(
    () => (data?.accounts ?? []).filter((a) => !a.isArchived && a.type === 'credit_card'),
    [data],
  );
  const cardSummary = React.useMemo(() => calculateCreditCardSummary(data?.accounts ?? []), [data]);
  const overdueCount = (data?.overdueEmis.length ?? 0) + (data?.overdueObligations.length ?? 0);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Top Bar */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 18,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <View>
          <Kicker>
            {greeting.toUpperCase()} · {data?.systemStatus.monthLabel?.toUpperCase() ?? 'IST'}
          </Kicker>
          <EditorialHeading size={22}>{firstName}</EditorialHeading>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable
            onPress={() => router.push('/search')}
            accessibilityLabel="Global search"
            style={{
              width: 38,
              height: 38,
              borderWidth: 1,
              borderColor: colors.borderStrong,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Search size={16} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={privateHome ? 'Show home amounts' : 'Hide home amounts'}
            disabled={!privacyReady}
            onPress={() => changePrivacy(!privateHome)}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            {privateHome ? (
              <Eye size={17} color={colors.ink} />
            ) : (
              <EyeOff size={17} color={colors.ink} />
            )}
          </Pressable>
          <Pressable
            onPress={toggleTheme}
            accessibilityLabel="Toggle theme"
            style={{
              width: 38,
              height: 38,
              borderWidth: 1,
              borderColor: colors.borderStrong,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {theme === 'dark' ? (
              <Sun size={16} color={colors.ink} />
            ) : (
              <Moon size={16} color={colors.ink} />
            )}
          </Pressable>
          <Pressable
            onPress={() => openModal('expense')}
            accessibilityLabel="New entry"
            style={{
              width: 38,
              height: 38,
              borderWidth: 1,
              borderColor: colors.primary,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Plus size={18} color={colors.primaryInk} />
          </Pressable>
        </View>
      </View>

      {!privacyReady ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.ink} />
        </View>
      ) : privateHome ? (
        <View style={{ padding: 18, gap: 12 }}>
          <EditorialHeading size={24}>Home amounts hidden</EditorialHeading>
          <Text style={{ color: colors.inkSecondary, fontFamily: FONTS.sansRegular }}>
            Financial details are hidden on Home on this device. Other screens still show your
            records.
          </Text>
          <NeoPopButton
            title="Show amounts"
            variant="secondary"
            onPress={() => changePrivacy(false)}
          />
          <NeoPopButton title="Record expense" onPress={() => openModal('expense')} />
        </View>
      ) : loading && !data ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={colors.ink} />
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
          <OfflineQueueBanner />
          <TenDayReminderBanner />
          {showingCached && (
            <CredCard style={{ padding: 12, borderColor: colors.borderStrong, gap: 3 }}>
              <Kicker>OFFLINE · SHOWING CACHED LEDGER</Kicker>
              <Text
                style={{ fontFamily: FONTS.sansRegular, fontSize: 12, color: colors.inkSecondary }}
              >
                You can still record new expenses — they will queue and sync automatically once
                online.
              </Text>
            </CredCard>
          )}
          {error && (
            <CredCard style={{ padding: 14, borderColor: colors.danger, gap: 8 }}>
              <Kicker color={colors.danger}>SYNC ERROR</Kicker>
              <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 13, color: colors.ink }}>
                {error}
              </Text>
              <NeoPopButton
                title="Retry"
                size="sm"
                variant="secondary"
                onPress={() => void load(true)}
              />
            </CredCard>
          )}

          {/* KAASU VAULT MONOLITH */}
          {data && (
            <CredCard accentCorners style={{ padding: 20, gap: 16 }}>
              <View style={{ gap: 8 }}>
                <Kicker>KAASU VAULT · LIQUID BALANCE</Kicker>
                <CredBadge
                  label="RECORDED CASH"
                  tone={data.totalAvailableBalancePaise < 0 ? 'danger' : 'muted'}
                />
              </View>

              <View style={{ gap: 6 }}>
                <MoneyText
                  paise={data.totalAvailableBalancePaise}
                  serif
                  size={36}
                  tone={data.totalAvailableBalancePaise < 0 ? 'expense' : 'default'}
                />
                <Text
                  style={{
                    fontFamily: FONTS.sansRegular,
                    fontSize: 13,
                    lineHeight: 19,
                    color: colors.inkSecondary,
                  }}
                >
                  Based on your recorded transactions. Investments and cards excluded.
                </Text>
              </View>

              {liquidAccounts.length > 0 && (
                <View
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: colors.divider,
                    paddingTop: 12,
                    gap: 8,
                  }}
                >
                  {liquidAccounts.slice(0, 3).map((acc) => (
                    <Pressable
                      key={acc.id}
                      onPress={() =>
                        router.push({ pathname: '/(tabs)/activity', params: { accountId: acc.id } })
                      }
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={{
                            fontFamily: FONTS.sansMedium,
                            fontSize: 13,
                            color: colors.inkSecondary,
                          }}
                        >
                          {acc.name}
                        </Text>
                        <Kicker>{acc.type.toUpperCase()}</Kicker>
                      </View>
                      <MoneyText paise={acc.currentBalancePaise} size={13} />
                    </Pressable>
                  ))}
                </View>
              )}

              <NeoPopButton
                title="New Entry"
                onPress={() => openModal('expense')}
                icon={<Plus size={15} color={colors.primaryInk} />}
              />
            </CredCard>
          )}

          {/* MONTHLY 3-COLUMN STRIP */}
          {data && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <CredCard style={{ flex: 1, padding: 13, gap: 6 }}>
                <Kicker>INCOME</Kicker>
                <MoneyText paise={data.currentMonthIncomePaise} tone="income" size={14} />
              </CredCard>
              <CredCard style={{ flex: 1, padding: 13, gap: 6 }}>
                <Kicker>SPENT</Kicker>
                <MoneyText paise={data.currentMonthExpensePaise} tone="expense" size={14} />
              </CredCard>
              <CredCard style={{ flex: 1, padding: 13, gap: 6 }}>
                <Kicker>NET</Kicker>
                <MoneyText paise={netMonthPaise} showSign tone="auto" size={14} />
              </CredCard>
            </View>
          )}

          {data && <CommitmentsList data={data} compact />}
          {data && typeof data.monthlyBudgetPaise === 'number' && data.monthlyBudgetPaise > 0 && (
            <CredCard style={{ padding: 14, gap: 10 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/insights')}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  minHeight: 44,
                }}
              >
                <EditorialHeading size={18}>Monthly spending target</EditorialHeading>
                <ChevronRight size={18} color={colors.ink} />
              </Pressable>
              <MoneyText paise={data.currentMonthExpensePaise} size={22} />
              <Text style={{ color: colors.inkSecondary }}>
                of {formatPaise(data.monthlyBudgetPaise)}
              </Text>
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel="Monthly spending target used"
                accessibilityValue={{
                  min: 0,
                  max: 100,
                  now: Math.min(
                    100,
                    Math.round((data.currentMonthExpensePaise / data.monthlyBudgetPaise) * 100),
                  ),
                }}
                style={{ height: 5, backgroundColor: colors.border, overflow: 'hidden' }}
              >
                <View
                  style={{
                    height: 5,
                    width: `${Math.min(100, (data.currentMonthExpensePaise / data.monthlyBudgetPaise) * 100)}%`,
                    backgroundColor:
                      data.currentMonthExpensePaise > data.monthlyBudgetPaise
                        ? colors.warning
                        : colors.ink,
                  }}
                />
              </View>
              <Text style={{ color: colors.inkSecondary }}>
                {formatPaise(Math.abs(data.monthlyBudgetPaise - data.currentMonthExpensePaise))}{' '}
                {data.currentMonthExpensePaise > data.monthlyBudgetPaise
                  ? 'above your target'
                  : 'remaining in your target'}{' '}
                · recorded expenses only
              </Text>
            </CredCard>
          )}
          {data?.generatedAt && (
            <Text style={{ color: colors.inkMuted, fontSize: 12 }}>
              Snapshot {formatDateIN(data.generatedAt)} · Recorded, not bank-synced
            </Text>
          )}
          {data &&
            data.recentTransactions.length === 0 &&
            data.accounts.length === 1 &&
            data.totalAvailableBalancePaise === 0 && (
              <CredCard style={{ padding: 14, gap: 10 }}>
                <EditorialHeading size={18}>Set up your money</EditorialHeading>
                <Text style={{ color: colors.inkSecondary }}>
                  Record your starting balance (not income), then add your first expense.
                </Text>
                <NeoPopButton
                  title="Set starting balance"
                  onPress={() => openModal('adjustment', { accountId: data.accounts[0]!.id })}
                />
                <NeoPopButton
                  title="Import a statement"
                  variant="secondary"
                  onPress={() => router.push('/statement-import')}
                />
              </CredCard>
            )}
          {/* OVERDUE ALERT */}
          {data && overdueCount > 0 && (
            <Pressable onPress={() => router.push('/loans')}>
              <CredCard
                style={{
                  padding: 14,
                  borderColor: colors.warning,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <AlertTriangle size={18} color={colors.warning} />
                  <View style={{ flex: 1 }}>
                    <Kicker color={colors.warning}>{copy.home.overdueLead}</Kicker>
                    <Text
                      style={{
                        fontFamily: FONTS.sansSemiBold,
                        fontSize: 13,
                        color: colors.ink,
                        marginTop: 2,
                      }}
                    >
                      {data.overdueEmis.length} overdue EMI(s) · {data.overdueObligations.length}{' '}
                      overdue obligation(s)
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.inkMuted} />
              </CredCard>
            </Pressable>
          )}

          {/* QUICK ACTION TILES */}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[
              {
                label: 'Expense',
                kicker: copy.home.quickKickers.expense,
                icon: ArrowUpRight,
                color: colors.expense,
                onPress: () => openModal('expense'),
              },
              {
                label: 'Income',
                kicker: copy.home.quickKickers.income,
                icon: ArrowDownLeft,
                color: colors.income,
                onPress: () => openModal('income'),
              },
              {
                label: 'Lend',
                kicker: copy.home.quickKickers.lend,
                icon: HandCoins,
                color: colors.warning,
                onPress: () => openModal('lend'),
              },
              {
                label: 'Repay',
                kicker: copy.home.quickKickers.repayment,
                icon: RefreshCw,
                color: colors.ink,
                onPress: () => openModal('repayment'),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Pressable
                  key={item.label}
                  onPress={item.onPress}
                  style={({ pressed }) => ({
                    flex: 1,
                    backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingVertical: 12,
                    paddingHorizontal: 8,
                    alignItems: 'center',
                    gap: 6,
                  })}
                >
                  <Icon size={16} color={item.color} />
                  <Text
                    style={{
                      fontFamily: FONTS.sansBold,
                      fontSize: 12,
                      color: colors.ink,
                    }}
                  >
                    {item.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: FONTS.monoBold,
                      fontSize: 8,
                      letterSpacing: 0.8,
                      color: colors.inkMuted,
                    }}
                  >
                    {item.kicker}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* INDEPENDENT RECEIVABLES & PAYABLES (NEVER OFFSET) */}
          {data && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={() => router.push('/(tabs)/people')} style={{ flex: 1 }}>
                <CredCard style={{ padding: 14, gap: 6 }}>
                  <Kicker color={colors.income}>OWED TO YOU</Kicker>
                  <MoneyText paise={data.outstandingReceivablesPaise} tone="income" size={17} />
                  <Text
                    style={{ fontFamily: FONTS.sansRegular, fontSize: 11, color: colors.inkMuted }}
                  >
                    Separate receivable
                  </Text>
                </CredCard>
              </Pressable>
              <Pressable onPress={() => router.push('/(tabs)/people')} style={{ flex: 1 }}>
                <CredCard style={{ padding: 14, gap: 6 }}>
                  <Kicker color={colors.warning}>YOU OWE</Kicker>
                  <MoneyText paise={data.outstandingPayablesPaise} tone="warning" size={17} />
                  <Text
                    style={{ fontFamily: FONTS.sansRegular, fontSize: 11, color: colors.inkMuted }}
                  >
                    Separate payable
                  </Text>
                </CredCard>
              </Pressable>
            </View>
          )}

          {/* CREDIT CARDS & BILLS */}
          {data && (
            <CredCard style={{ padding: 16, gap: 12 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <CreditCard size={16} color={colors.ink} />
                  <Kicker>CARDS & BILLS</Kicker>
                </View>
                <Pressable onPress={() => router.push('/(tabs)/cards')}>
                  <Kicker color={colors.ink}>VIEW ALL →</Kicker>
                </Pressable>
              </View>

              {creditCards.length === 0 ? (
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      fontFamily: FONTS.sansRegular,
                      fontSize: 12.5,
                      color: colors.inkSecondary,
                    }}
                  >
                    Track card bills, credit limits, and due dates without double-counting expenses.
                  </Text>
                  <NeoPopButton
                    title="+ Card"
                    size="sm"
                    variant="secondary"
                    onPress={() => openModal('credit_card')}
                  />
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: FONTS.sansMedium,
                        fontSize: 13,
                        color: colors.inkSecondary,
                      }}
                    >
                      Total outstanding ({creditCards.length}{' '}
                      {creditCards.length === 1 ? 'card' : 'cards'})
                    </Text>
                    <MoneyText
                      paise={cardSummary.totalOutstandingPaise}
                      tone={cardSummary.totalOutstandingPaise > 0 ? 'warning' : 'income'}
                      size={18}
                    />
                  </View>
                  {creditCards.slice(0, 2).map((card) => {
                    const duePaise = getCreditCardOutstandingPaise(card.currentBalancePaise);
                    const nextDue = getNextCardDueInfo(card.dueDay);
                    return (
                      <View
                        key={card.id}
                        style={{
                          borderTopWidth: 1,
                          borderTopColor: colors.divider,
                          paddingTop: 10,
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              fontFamily: FONTS.sansSemiBold,
                              fontSize: 13.5,
                              color: colors.ink,
                            }}
                          >
                            {card.name} {card.last4 ? `··${card.last4}` : ''}
                          </Text>
                          <Text
                            style={{
                              fontFamily: FONTS.monoMedium,
                              fontSize: 10.5,
                              color: colors.inkMuted,
                              marginTop: 2,
                            }}
                          >
                            {duePaise > 0
                              ? nextDue
                                ? `USUAL ${nextDue.label} (${nextDue.daysUntilDue}d)`
                                : 'OUTSTANDING'
                              : copy.cards.allClear}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <MoneyText
                            paise={duePaise}
                            size={13.5}
                            tone={duePaise > 0 ? 'warning' : 'muted'}
                          />
                          {duePaise > 0 && (
                            <NeoPopButton
                              title="Pay"
                              size="sm"
                              onPress={() => openModal('card_bill', { cardId: card.id })}
                            />
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </CredCard>
          )}

          {/* RECENT TRANSACTIONS */}
          {data && (
            <View style={{ gap: 10 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Kicker>RECENT ACTIVITY</Kicker>
                <Pressable onPress={() => router.push('/(tabs)/activity')}>
                  <Kicker color={colors.ink}>FULL LEDGER →</Kicker>
                </Pressable>
              </View>
              {data.recentTransactions.length === 0 ? (
                <CredCard style={{ padding: 20, alignItems: 'center' }}>
                  <Text
                    style={{
                      fontFamily: FONTS.sansRegular,
                      fontSize: 13,
                      color: colors.inkSecondary,
                    }}
                  >
                    No transactions yet. Tap New Entry to record your first entry.
                  </Text>
                </CredCard>
              ) : (
                <CredCard>
                  {data.recentTransactions.slice(0, 8).map((tx, idx) => (
                    <View
                      key={tx.id}
                      style={{
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: colors.divider,
                      }}
                    >
                      <TransactionItem tx={tx} onPress={() => router.push('/(tabs)/activity')} />
                    </View>
                  ))}
                </CredCard>
              )}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
