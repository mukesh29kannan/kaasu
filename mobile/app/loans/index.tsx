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
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react-native';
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
import { apiFetch } from '@/lib/api';
import { formatDateIN } from '@/lib/paise';
import { FONTS } from '@/theme/tokens';
import type { LoansOverviewDTO } from '@/types/finance';

export default function LoansScreen() {
  const { colors, copy, refreshCounter, openModal } = useApp();
  const router = useRouter();
  const [data, setData] = React.useState<LoansOverviewDTO | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);

  const load = React.useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await apiFetch<LoansOverviewDTO>('/api/loans');
      setData(res);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void load(false);
  }, [load, refreshCounter]);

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
            <Kicker>LIABILITIES & SCHEDULES</Kicker>
            <EditorialHeading size={22}>Loans & EMIs</EditorialHeading>
          </View>
        </View>
        <NeoPopButton
          title="Add"
          size="sm"
          onPress={() => openModal('loan')}
          icon={<Plus size={14} color={colors.primaryInk} />}
        />
      </View>

      {loading && !data ? (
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
            {copy.loans.subtitle}
          </Text>

          {data && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <CredCard style={{ flex: 1, padding: 14, gap: 5 }}>
                <Kicker>MONTHLY EMI</Kicker>
                <MoneyText paise={data.summary.monthlyEmiObligationPaise} tone="warning" size={16} />
              </CredCard>
              <CredCard style={{ flex: 1, padding: 14, gap: 5 }}>
                <Kicker>KNOWN OUTSTANDING</Kicker>
                {data.summary.totalKnownOutstandingPaise !== null ? (
                  <MoneyText paise={data.summary.totalKnownOutstandingPaise} size={16} />
                ) : (
                  <Text style={{ fontFamily: FONTS.monoBold, fontSize: 13, color: colors.inkMuted }}>
                    Unknown
                  </Text>
                )}
              </CredCard>
            </View>
          )}

          {data && data.overdueEmis.length > 0 && (
            <CredCard style={{ padding: 14, borderColor: colors.danger, gap: 8 }}>
              <Kicker color={colors.danger}>OVERDUE EMIs ({data.overdueEmis.length})</Kicker>
              {data.overdueEmis.map((emi) => (
                <Pressable
                  key={emi.id}
                  onPress={() => router.push(`/loans/${emi.loanId}`)}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: 8,
                    borderTopWidth: 1,
                    borderTopColor: colors.divider,
                  }}
                >
                  <View>
                    <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 13.5, color: colors.ink }}>
                      {emi.loanName ?? 'Loan'} · #{emi.installmentNumber}
                    </Text>
                    <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 11, color: colors.danger }}>
                      Due {formatDateIN(emi.dueDate)}
                    </Text>
                  </View>
                  <MoneyText paise={emi.remainingAmountPaise} tone="expense" size={14} />
                </Pressable>
              ))}
            </CredCard>
          )}

          {!data || data.loans.length === 0 ? (
            <EmptyBox
              title={copy.loans.emptyTitle}
              description={copy.loans.emptyDesc}
              actionTitle="Add Loan"
              onAction={() => openModal('loan')}
            />
          ) : (
            <View style={{ gap: 12 }}>
              {data.loans.map((loan) => (
                <Pressable key={loan.id} onPress={() => router.push(`/loans/${loan.id}`)}>
                  <CredCard accentCorners style={{ padding: 16, gap: 10 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={{ flex: 1 }}>
                        <Kicker>{loan.lender.toUpperCase()} · {loan.loanType.replace('_', ' ').toUpperCase()}</Kicker>
                        <EditorialHeading size={19}>{loan.name}</EditorialHeading>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <CredBadge
                          label={loan.status}
                          tone={loan.status === 'closed' ? 'success' : 'warning'}
                        />
                        <ChevronRight size={16} color={colors.inkMuted} />
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <View>
                        <Kicker>OUTSTANDING</Kicker>
                        {loan.outstandingPrincipalPaise !== null && loan.outstandingPrincipalPaise !== undefined ? (
                          <MoneyText paise={loan.outstandingPrincipalPaise} size={16} />
                        ) : (
                          <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 12, color: colors.inkMuted }}>
                            Not reported
                          </Text>
                        )}
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Kicker>EMI</Kicker>
                        {loan.emiAmountPaise ? (
                          <MoneyText paise={loan.emiAmountPaise} tone="warning" size={15} />
                        ) : (
                          <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 12, color: colors.inkMuted }}>
                            —
                          </Text>
                        )}
                      </View>
                    </View>
                  </CredCard>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
