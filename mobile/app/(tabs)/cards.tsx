import * as React from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CreditCard, Plus } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import {
  CredBadge,
  CredCard,
  EditorialHeading,
  EmptyBox,
  Kicker,
  MoneyText,
  NeoPopButton,
} from '@/components/CredUI';
import { StatementEditor } from '@/components/StatementEditor';
import { TransactionItem } from '@/components/TransactionItem';
import { apiFetch } from '@/lib/api';
import {
  calculateCreditCardSummary,
  getCreditCardAvailableLimitPaise,
  getCreditCardOutstandingPaise,
  getCreditCardUtilizationPercent,
  getNextCardDueInfo,
} from '@/lib/paise';
import { FONTS } from '@/theme/tokens';
import type { AccountDTO, PaginatedTransactions, TransactionDTO } from '@/types/finance';

export default function CardsScreen() {
  const { colors, copy, refreshCounter, openModal } = useApp();
  const router = useRouter();
  const [cards, setCards] = React.useState<AccountDTO[]>([]);
  const [cardTxs, setCardTxs] = React.useState<TransactionDTO[]>([]);
  const [txFilter, setTxFilter] = React.useState<'all' | 'spends' | 'bills'>('all');
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);

  const load = React.useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [accountsRes, txRes] = await Promise.all([
        apiFetch<AccountDTO[]>('/api/accounts'),
        apiFetch<PaginatedTransactions>('/api/transactions?limit=100'),
      ]);
      const activeCards = accountsRes.filter((a) => !a.isArchived && a.type === 'credit_card');
      const cardIds = new Set(activeCards.map((c) => c.id));
      const relevantTxs = txRes.items.filter(
        (tx) => cardIds.has(tx.accountId) || (tx.toAccountId ? cardIds.has(tx.toAccountId) : false),
      );
      setCards(activeCards);
      setCardTxs(relevantTxs);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void load(false);
  }, [load, refreshCounter]);

  const summary = React.useMemo(() => calculateCreditCardSummary(cards), [cards]);
  const cardIdSet = React.useMemo(() => new Set(cards.map((c) => c.id)), [cards]);

  const visibleTxs = React.useMemo(() => {
    return cardTxs.filter((tx) => {
      const isBillPayment =
        tx.type === 'transfer' && tx.toAccountId && cardIdSet.has(tx.toAccountId);
      if (txFilter === 'bills') return Boolean(isBillPayment);
      if (txFilter === 'spends') return !isBillPayment && cardIdSet.has(tx.accountId);
      return true;
    });
  }, [cardTxs, cardIdSet, txFilter]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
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
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Kicker>CREDIT CARDS & BILLS</Kicker>
          <EditorialHeading size={24}>Cards</EditorialHeading>
        </View>
        <NeoPopButton
          title="Add Card"
          size="sm"
          onPress={() => openModal('credit_card')}
          icon={<Plus size={14} color={colors.primaryInk} />}
        />
      </View>

      {loading ? (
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
          <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 13, color: colors.inkSecondary }}>
            {copy.cards.subtitle}
          </Text>

          {cards.length === 0 ? (
            <EmptyBox
              title={copy.cards.emptyTitle}
              description={copy.cards.emptyDesc}
              actionTitle="Add Credit Card"
              onAction={() => openModal('credit_card')}
            />
          ) : (
            <>
              {/* 2x2 Summary Ribbon */}
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <CredCard style={{ flex: 1, padding: 14, gap: 6 }}>
                    <Kicker>CARD OUTSTANDING</Kicker>
                    <MoneyText
                      paise={summary.totalOutstandingPaise}
                      tone={summary.totalOutstandingPaise > 0 ? 'warning' : 'income'}
                      size={18}
                    />
                  </CredCard>
                  <CredCard style={{ flex: 1, padding: 14, gap: 6 }}>
                    <Kicker>KNOWN LIMITS</Kicker>
                    {summary.totalCreditLimitPaise > 0 ? (
                      <MoneyText paise={summary.totalCreditLimitPaise} size={18} />
                    ) : (
                      <Text
                        style={{ fontFamily: FONTS.monoBold, fontSize: 14, color: colors.inkMuted }}
                      >
                        Not set
                      </Text>
                    )}
                  </CredCard>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <CredCard style={{ flex: 1, padding: 14, gap: 6 }}>
                    <Kicker>AVAILABLE CREDIT</Kicker>
                    {summary.totalAvailableLimitPaise !== null ? (
                      <MoneyText paise={summary.totalAvailableLimitPaise} tone="income" size={16} />
                    ) : (
                      <Text
                        style={{ fontFamily: FONTS.monoBold, fontSize: 13, color: colors.inkMuted }}
                      >
                        —
                      </Text>
                    )}
                  </CredCard>
                  <CredCard style={{ flex: 1, padding: 14, gap: 6 }}>
                    <Kicker>UTILIZATION</Kicker>
                    <Text
                      style={{
                        fontFamily: FONTS.monoBold,
                        fontSize: 16,
                        color:
                          summary.utilizationPercent === null
                            ? colors.inkMuted
                            : summary.utilizationPercent >= 70
                              ? colors.danger
                              : summary.utilizationPercent >= 30
                                ? colors.warning
                                : colors.income,
                      }}
                    >
                      {summary.utilizationPercent !== null ? `${summary.utilizationPercent}%` : '—'}
                    </Text>
                  </CredCard>
                </View>
              </View>

              {/* Card Deck */}
              <View style={{ gap: 14 }}>
                {cards.map((card) => {
                  const duePaise = getCreditCardOutstandingPaise(card.currentBalancePaise);
                  const availPaise = getCreditCardAvailableLimitPaise(
                    card.creditLimitPaise,
                    card.currentBalancePaise,
                  );
                  const utilPct = getCreditCardUtilizationPercent(
                    card.creditLimitPaise,
                    card.currentBalancePaise,
                  );
                  const nextDue = getNextCardDueInfo(card.dueDay);
                  const utilColor =
                    utilPct === null
                      ? colors.inkMuted
                      : utilPct >= 70
                        ? colors.danger
                        : utilPct >= 30
                          ? colors.warning
                          : colors.income;

                  return (
                    <CredCard key={card.id} accentCorners style={{ padding: 18, gap: 14 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 10,
                        }}
                      >
                        <View style={{ flex: 1, gap: 3 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <CreditCard size={14} color={colors.inkSecondary} />
                            <Kicker>
                              {(card.institution || 'CREDIT CARD').toUpperCase()}
                              {card.last4 ? ` · •••• ${card.last4}` : ''}
                            </Kicker>
                          </View>
                          <EditorialHeading size={20}>{card.name}</EditorialHeading>
                        </View>
                        {duePaise === 0 ? (
                          <CredBadge label={copy.cards.allClear} tone="success" />
                        ) : nextDue ? (
                          <CredBadge
                            label={
                              nextDue.daysUntilDue === 0
                                ? 'USUAL DATE TODAY'
                                : `USUAL ${nextDue.label} · ${nextDue.daysUntilDue}D`
                            }
                            tone="muted"
                          />
                        ) : (
                          <CredBadge label="OUTSTANDING" tone="warning" />
                        )}
                      </View>

                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'flex-end',
                        }}
                      >
                        <View style={{ gap: 3 }}>
                          <Kicker>CURRENT OUTSTANDING</Kicker>
                          <MoneyText
                            paise={duePaise}
                            serif
                            size={28}
                            tone={duePaise > 0 ? 'warning' : 'income'}
                          />
                        </View>
                        {availPaise !== null && (
                          <View style={{ alignItems: 'flex-end', gap: 3 }}>
                            <Kicker>AVAILABLE</Kicker>
                            <MoneyText paise={availPaise} size={14} tone="muted" />
                          </View>
                        )}
                      </View>

                      <StatementEditor card={card} />
                      {/* Utilization Bar */}
                      {utilPct !== null && (
                        <View style={{ gap: 6 }}>
                          <View
                            style={{
                              height: 5,
                              backgroundColor: colors.bgSecondary,
                              overflow: 'hidden',
                            }}
                          >
                            <View
                              style={{
                                height: '100%',
                                width: `${Math.min(100, utilPct)}%`,
                                backgroundColor: utilColor,
                              }}
                            />
                          </View>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <Text
                              style={{
                                fontFamily: FONTS.sansRegular,
                                fontSize: 11.5,
                                color: colors.inkSecondary,
                              }}
                            >
                              {utilPct >= 70
                                ? copy.cards.utilHigh
                                : utilPct >= 30
                                  ? copy.cards.utilModerate
                                  : copy.cards.utilHealthy}
                            </Text>
                            <Text
                              style={{ fontFamily: FONTS.monoBold, fontSize: 11, color: utilColor }}
                            >
                              {utilPct}% USED
                            </Text>
                          </View>
                        </View>
                      )}

                      {/* Actions */}
                      <View style={{ flexDirection: 'row', gap: 8, paddingTop: 4 }}>
                        <NeoPopButton
                          title="Record payment"
                          size="sm"
                          onPress={() => openModal('card_bill', { cardId: card.id })}
                          style={{ flex: 1 }}
                        />
                        <NeoPopButton
                          title="Add Spend"
                          size="sm"
                          variant="secondary"
                          onPress={() => openModal('expense', { accountId: card.id })}
                          style={{ flex: 1 }}
                        />
                        <Pressable
                          onPress={() =>
                            router.push({
                              pathname: '/(tabs)/activity',
                              params: { accountId: card.id },
                            })
                          }
                          style={{
                            height: 38,
                            paddingHorizontal: 12,
                            borderWidth: 1,
                            borderColor: colors.borderStrong,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Kicker color={colors.ink}>LOG</Kicker>
                        </Pressable>
                      </View>
                    </CredCard>
                  );
                })}
              </View>

              {/* Inline Card Ledger */}
              <View style={{ gap: 10 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Kicker>CARD ACTIVITY & BILL PAYMENTS</Kicker>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'spends', label: 'Spends' },
                        { id: 'bills', label: 'Bills' },
                      ] as const
                    ).map((f) => {
                      const active = txFilter === f.id;
                      return (
                        <Pressable
                          key={f.id}
                          onPress={() => setTxFilter(f.id)}
                          style={{
                            paddingHorizontal: 9,
                            paddingVertical: 4,
                            borderWidth: 1,
                            borderColor: active ? colors.ink : colors.border,
                            backgroundColor: active ? colors.ink : colors.surface,
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: FONTS.monoBold,
                              fontSize: 9.5,
                              color: active ? colors.bg : colors.inkSecondary,
                            }}
                          >
                            {f.label.toUpperCase()}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {visibleTxs.length === 0 ? (
                  <CredCard style={{ padding: 20, alignItems: 'center' }}>
                    <Text
                      style={{
                        fontFamily: FONTS.sansRegular,
                        fontSize: 13,
                        color: colors.inkSecondary,
                      }}
                    >
                      No card transactions in this filter yet.
                    </Text>
                  </CredCard>
                ) : (
                  <CredCard>
                    {visibleTxs.slice(0, 15).map((tx, idx) => (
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
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
