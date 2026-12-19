import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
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
import { apiFetch } from '@/lib/api';
import { formatDateIN } from '@/lib/paise';
import { FONTS } from '@/theme/tokens';
import type { PersonDetailDTO } from '@/types/finance';

export default function PersonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, refreshCounter, openModal } = useApp();
  const [detail, setDetail] = React.useState<PersonDetailDTO | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);

  const load = React.useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (isRefresh) setRefreshing(true);
      try {
        const res = await apiFetch<PersonDetailDTO>(`/api/people/${id}`);
        setDetail(res);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  React.useEffect(() => {
    void load(false);
  }, [load, refreshCounter]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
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
        <View style={{ flex: 1 }}>
          <Kicker>PERSON LEDGER</Kicker>
          <EditorialHeading size={21}>
            {detail?.person.name ?? 'Loading...'}
          </EditorialHeading>
        </View>
      </View>

      {loading && !detail ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={colors.ink} />
        </View>
      ) : !detail ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Text style={{ fontFamily: FONTS.sansRegular, color: colors.inkSecondary }}>
            Person not found.
          </Text>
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
          {/* Independent Receivables & Payables (Never offset) */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <CredCard accentCorners style={{ flex: 1, padding: 14, gap: 5 }}>
              <Kicker color={colors.income}>OWES YOU</Kicker>
              <MoneyText paise={detail.outstandingReceivablesPaise} tone="income" size={18} />
              <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 11, color: colors.inkMuted }}>
                {detail.activeLendingCount} active lending
              </Text>
            </CredCard>
            <CredCard accentCorners style={{ flex: 1, padding: 14, gap: 5 }}>
              <Kicker color={colors.warning}>YOU OWE</Kicker>
              <MoneyText paise={detail.outstandingPayablesPaise} tone="warning" size={18} />
              <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 11, color: colors.inkMuted }}>
                {detail.activeBorrowingCount} active borrowing
              </Text>
            </CredCard>
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <NeoPopButton
              title="Lend"
              size="sm"
              onPress={() => openModal('lend', { personId: detail.person.id })}
              style={{ flex: 1 }}
            />
            <NeoPopButton
              title="Borrow"
              size="sm"
              variant="secondary"
              onPress={() => openModal('borrow', { personId: detail.person.id })}
              style={{ flex: 1 }}
            />
          </View>

          {/* Obligations */}
          <View style={{ gap: 10 }}>
            <Kicker>OBLIGATIONS ({detail.obligations.length})</Kicker>
            {detail.obligations.length === 0 ? (
              <CredCard style={{ padding: 18 }}>
                <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 13, color: colors.inkSecondary }}>
                  No lending or borrowing obligations with {detail.person.name} yet.
                </Text>
              </CredCard>
            ) : (
              detail.obligations.map((ob) => (
                <CredCard key={ob.id} style={{ padding: 14, gap: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Kicker color={ob.direction === 'lent' ? colors.income : colors.warning}>
                        {ob.direction === 'lent' ? 'YOU LENT' : 'YOU BORROWED'}
                      </Kicker>
                      <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 11, color: colors.inkMuted, marginTop: 2 }}>
                        {formatDateIN(ob.date)}
                        {ob.expectedRepaymentDate ? ` · Due ${formatDateIN(ob.expectedRepaymentDate)}` : ''}
                      </Text>
                    </View>
                    <CredBadge
                      label={ob.status.replace('_', ' ')}
                      tone={ob.status === 'settled' ? 'success' : ob.status === 'overdue' ? 'danger' : 'warning'}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Kicker>REMAINING</Kicker>
                      <MoneyText
                        paise={ob.remainingAmountPaise}
                        tone={ob.direction === 'lent' ? 'income' : 'warning'}
                        size={16}
                      />
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Kicker>ORIGINAL</Kicker>
                      <MoneyText paise={ob.originalAmountPaise} tone="muted" size={13} />
                    </View>
                  </View>
                  {ob.remainingAmountPaise > 0 && (
                    <NeoPopButton
                      title="Record Repayment"
                      size="sm"
                      variant="secondary"
                      onPress={() => openModal('repayment', { obligationId: ob.id, personId: detail.person.id })}
                    />
                  )}
                </CredCard>
              ))
            )}
          </View>

          {/* Transactions */}
          {detail.transactions.length > 0 && (
            <View style={{ gap: 10 }}>
              <Kicker>HISTORY ({detail.transactions.length})</Kicker>
              <CredCard>
                {detail.transactions.map((tx, idx) => (
                  <View
                    key={tx.id}
                    style={{ borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: colors.divider }}
                  >
                    <TransactionItem tx={tx} />
                  </View>
                ))}
              </CredCard>
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
