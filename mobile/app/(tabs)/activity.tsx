import * as React from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, Search, X } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import {
  CredCard,
  EditorialHeading,
  EmptyBox,
  Kicker,
  NeoPopButton,
} from '@/components/CredUI';
import { TransactionItem } from '@/components/TransactionItem';
import { OfflineQueueBanner } from '@/components/OfflineQueueBanner';
import { apiFetch, ApiError } from '@/lib/api';
import { isLikelyNetworkError, readCachedJson, writeCachedJson } from '@/lib/offline-queue';
import { formatDateIN, formatPaise } from '@/lib/paise';
import { FONTS } from '@/theme/tokens';
import type { PaginatedTransactions, TransactionDTO } from '@/types/finance';

const TYPE_FILTERS = [
  { value: '', label: 'All' },
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'emi_payment', label: 'EMI' },
  { value: 'money_lent', label: 'Lent' },
  { value: 'money_borrowed', label: 'Borrowed' },
] as const;

export default function ActivityScreen() {
  const { colors, copy, refreshCounter, triggerRefresh, openModal, showToast, showPaise } =
    useApp();
  const params = useLocalSearchParams<{ accountId?: string; search?: string }>();
  const router = useRouter();
  const [accountFilter, setAccountFilter] = React.useState<string>(params.accountId || '');
  const [typeFilter, setTypeFilter] = React.useState<string>('');
  const [search, setSearch] = React.useState(params.search || '');
  const [items, setItems] = React.useState<TransactionDTO[]>([]);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [total, setTotal] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);

  React.useEffect(() => {
    if (params.accountId !== undefined) {
      setAccountFilter(params.accountId || '');
    }
  }, [params.accountId]);

  React.useEffect(() => {
    if (params.search !== undefined) {
      setSearch(params.search || '');
    }
  }, [params.search]);

  const fetchPage = React.useCallback(
    async (targetPage: number, mode: 'replace' | 'append' | 'refresh') => {
      if (mode === 'refresh') setRefreshing(true);
      else if (mode === 'append') setLoadingMore(true);
      else setLoading(true);

      try {
        const qs = new URLSearchParams({
          page: String(targetPage),
          limit: '25',
        });
        if (typeFilter) qs.set('type', typeFilter);
        if (accountFilter) qs.set('accountId', accountFilter);
        if (search.trim()) qs.set('search', search.trim());

        const res = await apiFetch<PaginatedTransactions>(`/api/transactions?${qs.toString()}`);
        setItems((prev) => (mode === 'append' ? [...prev, ...res.items] : res.items));
        setPage(res.page);
        setTotalPages(res.totalPages);
        setTotal(res.total);
        if (targetPage === 1 && !typeFilter && !accountFilter && !search.trim()) {
          void writeCachedJson('transactions_page_1', res);
        }
      } catch (err) {
        if (isLikelyNetworkError(err) && targetPage === 1 && !typeFilter && !accountFilter && !search.trim()) {
          const cached = await readCachedJson<PaginatedTransactions>('transactions_page_1');
          if (cached) {
            setItems(cached.items);
            setPage(cached.page);
            setTotalPages(cached.totalPages);
            setTotal(cached.total);
            return;
          }
        }
        showToast(err instanceof Error ? err.message : 'Could not load activity', 'danger');
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [typeFilter, accountFilter, search, showToast],
  );

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchPage(1, 'replace');
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchPage, refreshCounter]);

  function handleInspect(tx: TransactionDTO) {
    const amountStr = formatPaise(tx.amountPaise, { showDecimals: showPaise });
    const details = [
      `Amount: ${amountStr}`,
      `Date: ${formatDateIN(tx.date)}`,
      `Account: ${tx.accountName ?? 'Account'}${tx.toAccountName ? ` → ${tx.toAccountName}` : ''}`,
      tx.categoryName ? `Category: ${tx.categoryName}` : null,
      tx.personName ? `Person: ${tx.personName}` : null,
      tx.notes ? `Notes: ${tx.notes}` : null,
      tx.isReversed ? 'Status: Reversed' : null,
    ]
      .filter(Boolean)
      .join('\n');

    if (tx.isReversed) {
      Alert.alert(tx.description, details, [{ text: 'Close' }]);
      return;
    }

    Alert.alert(tx.description, details, [
      { text: 'Close', style: 'cancel' },
      {
        text: 'Reverse Entry',
        style: 'destructive',
        onPress: () => {
          Alert.alert(
            'Reverse this transaction?',
            'A compensating reversal entry will be posted and balances will be restored.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Reverse',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await apiFetch(`/api/transactions/${tx.id}`, { method: 'DELETE' });
                    showToast(copy.toasts.reversed);
                    triggerRefresh();
                  } catch (err) {
                    showToast(
                      err instanceof ApiError ? err.message : 'Could not reverse transaction',
                      'danger',
                    );
                  }
                },
              },
            ],
          );
        },
      },
    ]);
  }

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
        <View>
          <Kicker>TRANSACTION LEDGER · {total} ENTRIES</Kicker>
          <EditorialHeading size={24}>Activity</EditorialHeading>
        </View>
        <NeoPopButton
          title="New"
          size="sm"
          onPress={() => openModal('expense')}
          icon={<Plus size={14} color={colors.primaryInk} />}
        />
      </View>

      {/* Search & Filter Controls */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            paddingHorizontal: 12,
            height: 44,
          }}
        >
          <Search size={15} color={colors.inkMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search description, notes..."
            placeholderTextColor={colors.inkMuted}
            style={{
              flex: 1,
              color: colors.ink,
              fontFamily: FONTS.sansRegular,
              fontSize: 14,
            }}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <X size={15} color={colors.inkMuted} />
            </Pressable>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {accountFilter ? (
            <Pressable
              onPress={() => {
                setAccountFilter('');
                router.setParams({ accountId: '' });
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 11,
                paddingVertical: 7,
                backgroundColor: colors.ink,
                borderWidth: 1,
                borderColor: colors.ink,
              }}
            >
              <Text style={{ fontFamily: FONTS.monoBold, fontSize: 10.5, color: colors.bg }}>
                ACCOUNT FILTER ✕
              </Text>
            </Pressable>
          ) : null}
          {TYPE_FILTERS.map((f) => {
            const active = typeFilter === f.value;
            return (
              <Pressable
                key={f.value || 'all'}
                onPress={() => setTypeFilter(f.value)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderWidth: 1,
                  borderColor: active ? colors.ink : colors.border,
                  backgroundColor: active ? colors.ink : colors.surface,
                }}
              >
                <Text
                  style={{
                    fontFamily: FONTS.monoBold,
                    fontSize: 10.5,
                    letterSpacing: 1,
                    textTransform: 'uppercase',
                    color: active ? colors.bg : colors.inkSecondary,
                  }}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void fetchPage(1, 'refresh')}
            tintColor={colors.ink}
          />
        }
      >
        <OfflineQueueBanner />
        {loading ? (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={colors.ink} />
          </View>
        ) : items.length === 0 ? (
          <EmptyBox
            title="No matching entries"
            description="Adjust your search or record a new expense, income, or transfer."
            actionTitle="New Entry"
            onAction={() => openModal('expense')}
          />
        ) : (
          <>
            <CredCard>
              {items.map((tx, idx) => (
                <View
                  key={tx.id}
                  style={{
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: colors.divider,
                  }}
                >
                  <TransactionItem tx={tx} onPress={handleInspect} />
                </View>
              ))}
            </CredCard>

            {page < totalPages && (
              <NeoPopButton
                title="Load More"
                variant="secondary"
                loading={loadingMore}
                onPress={() => void fetchPage(page + 1, 'append')}
              />
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
