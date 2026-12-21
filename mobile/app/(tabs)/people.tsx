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
import { Bell, ChevronRight, UserPlus } from 'lucide-react-native';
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
import { PaymentReminderModal } from '@/components/PaymentReminderModal';
import { TenDayReminderBanner } from '@/components/TenDayReminderBanner';
import { apiFetch } from '@/lib/api';
import { formatDateIN } from '@/lib/paise';
import type { PaymentReminderTarget } from '@/lib/payment-reminder';
import { FONTS } from '@/theme/tokens';
import type { ObligationDTO, PersonBalanceSummary } from '@/types/finance';

export default function PeopleScreen() {
  const { colors, copy, refreshCounter, openModal } = useApp();
  const router = useRouter();
  const [segment, setSegment] = React.useState<'people' | 'lending' | 'borrowing'>('people');
  const [people, setPeople] = React.useState<PersonBalanceSummary[]>([]);
  const [lentList, setLentList] = React.useState<ObligationDTO[]>([]);
  const [borrowedList, setBorrowedList] = React.useState<ObligationDTO[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [remindTarget, setRemindTarget] = React.useState<PaymentReminderTarget | null>(null);

  const load = React.useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [pRes, lRes, bRes] = await Promise.all([
        apiFetch<PersonBalanceSummary[]>('/api/people'),
        apiFetch<ObligationDTO[]>('/api/lending'),
        apiFetch<ObligationDTO[]>('/api/borrowing'),
      ]);
      setPeople(pRes);
      setLentList(lRes);
      setBorrowedList(bRes);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void load(false);
  }, [load, refreshCounter]);

  const totalReceivable = React.useMemo(
    () => people.reduce((acc, p) => acc + p.outstandingReceivablesPaise, 0),
    [people],
  );
  const totalPayable = React.useMemo(
    () => people.reduce((acc, p) => acc + p.outstandingPayablesPaise, 0),
    [people],
  );

  const activeObligations = segment === 'lending' ? lentList : borrowedList;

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
          <Kicker>RECEIVABLES & PAYABLES</Kicker>
          <EditorialHeading size={24}>People</EditorialHeading>
        </View>
        <NeoPopButton
          title="Add"
          size="sm"
          onPress={() => openModal('person')}
          icon={<UserPlus size={14} color={colors.primaryInk} />}
        />
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={colors.ink} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 36, gap: 14 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={colors.ink}
            />
          }
        >
          <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 13, color: colors.inkSecondary }}>
            {copy.people.subtitle}
          </Text>

          <TenDayReminderBanner />

          {/* STRICTLY SEPARATE TOTALS (NEVER OFFSET) */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <CredCard style={{ flex: 1, padding: 14, gap: 5 }}>
              <Kicker color={colors.income}>OWED TO YOU</Kicker>
              <MoneyText paise={totalReceivable} tone="income" size={18} />
            </CredCard>
            <CredCard style={{ flex: 1, padding: 14, gap: 5 }}>
              <Kicker color={colors.warning}>YOU OWE</Kicker>
              <MoneyText paise={totalPayable} tone="warning" size={18} />
            </CredCard>
          </View>

          {/* Quick Lending / Borrowing Actions */}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <NeoPopButton
              title="Lend Money"
              size="sm"
              variant="secondary"
              onPress={() => openModal('lend')}
              style={{ flex: 1 }}
            />
            <NeoPopButton
              title="Borrow Money"
              size="sm"
              variant="secondary"
              onPress={() => openModal('borrow')}
              style={{ flex: 1 }}
            />
          </View>

          {/* Segment Switcher */}
          <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: colors.borderStrong }}>
            {(
              [
                { id: 'people', label: `People (${people.length})` },
                { id: 'lending', label: `Lending (${lentList.length})` },
                { id: 'borrowing', label: `Borrowing (${borrowedList.length})` },
              ] as const
            ).map((tab) => {
              const active = segment === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setSegment(tab.id)}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    alignItems: 'center',
                    backgroundColor: active ? colors.ink : colors.surface,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: FONTS.monoBold,
                      fontSize: 10,
                      letterSpacing: 0.8,
                      textTransform: 'uppercase',
                      color: active ? colors.bg : colors.inkSecondary,
                    }}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {segment === 'people' ? (
            people.length === 0 ? (
              <EmptyBox
                title={copy.people.emptyTitle}
                description={copy.people.emptyDesc}
                actionTitle="Add Person"
                onAction={() => openModal('person')}
              />
            ) : (
              <CredCard>
                {people.map((entry, idx) => (
                  <Pressable
                    key={entry.person.id}
                    onPress={() => router.push(`/people/${entry.person.id}`)}
                    style={({ pressed }) => ({
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderTopColor: colors.divider,
                      padding: 15,
                      backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                    })}
                  >
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 15, color: colors.ink }}>
                        {entry.person.name}
                      </Text>
                      <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 12, color: colors.inkMuted }}>
                        {entry.person.phone || entry.person.email || 'Tap to view separate ledgers'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 5 }}>
                      {entry.outstandingReceivablesPaise > 0 && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <Kicker color={colors.income}>OWES YOU</Kicker>
                          <MoneyText paise={entry.outstandingReceivablesPaise} tone="income" size={13} />
                        </View>
                      )}
                      {entry.outstandingPayablesPaise > 0 && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <Kicker color={colors.warning}>YOU OWE</Kicker>
                          <MoneyText paise={entry.outstandingPayablesPaise} tone="warning" size={13} />
                        </View>
                      )}
                      {entry.outstandingReceivablesPaise > 0 && (
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            setRemindTarget({
                              personId: entry.person.id,
                              personName: entry.person.name,
                              phone: entry.person.phone,
                              email: entry.person.email,
                              totalRemainingPaise: entry.outstandingReceivablesPaise,
                              obligations: lentList.filter((o) => o.personId === entry.person.id),
                            });
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            borderWidth: 1,
                            borderColor: colors.borderStrong,
                            backgroundColor: colors.bg,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                          }}
                        >
                          <Bell size={10} color={colors.income} />
                          <Text style={{ fontFamily: FONTS.monoBold, fontSize: 9.5, color: colors.ink }}>
                            REMIND
                          </Text>
                        </Pressable>
                      )}
                      {entry.outstandingReceivablesPaise === 0 && entry.outstandingPayablesPaise === 0 && (
                        <Kicker>SETTLED</Kicker>
                      )}
                    </View>
                    <ChevronRight size={16} color={colors.inkMuted} />
                  </Pressable>
                ))}
              </CredCard>
            )
          ) : activeObligations.length === 0 ? (
            <EmptyBox
              title={segment === 'lending' ? 'No lending records' : 'No borrowing records'}
              description={
                segment === 'lending'
                  ? 'Track money you lend to friends or family separately from your expenses.'
                  : 'Track money you borrow separately from your income.'
              }
              actionTitle={segment === 'lending' ? 'Lend Money' : 'Borrow Money'}
              onAction={() => openModal(segment === 'lending' ? 'lend' : 'borrow')}
            />
          ) : (
            <View style={{ gap: 10 }}>
              {activeObligations.map((ob) => (
                <CredCard key={ob.id} style={{ padding: 15, gap: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 15, color: colors.ink }}>
                        {ob.personName ?? 'Person'}
                      </Text>
                      <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 11, color: colors.inkMuted }}>
                        {formatDateIN(ob.date)}
                        {ob.expectedRepaymentDate ? ` · Due ${formatDateIN(ob.expectedRepaymentDate)}` : ''}
                      </Text>
                    </View>
                    <CredBadge
                      label={ob.status.replace('_', ' ')}
                      tone={
                        ob.status === 'settled'
                          ? 'success'
                          : ob.status === 'overdue'
                            ? 'danger'
                            : 'warning'
                      }
                    />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Kicker>REMAINING</Kicker>
                      <MoneyText
                        paise={ob.remainingAmountPaise}
                        tone={ob.direction === 'lent' ? 'income' : 'warning'}
                        size={17}
                      />
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Kicker>ORIGINAL</Kicker>
                      <MoneyText paise={ob.originalAmountPaise} tone="muted" size={13} />
                    </View>
                  </View>

                  {ob.remainingAmountPaise > 0 && (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <NeoPopButton
                        title="Record Repayment"
                        size="sm"
                        variant="secondary"
                        onPress={() => openModal('repayment', { obligationId: ob.id, personId: ob.personId })}
                        style={{ flex: 1 }}
                      />
                      {ob.direction === 'lent' && (
                        <NeoPopButton
                          title="Remind"
                          size="sm"
                          variant="outline"
                          icon={<Bell size={13} color={colors.ink} />}
                          onPress={() => {
                            const matched = people.find((p) => p.person.id === ob.personId)?.person;
                            setRemindTarget({
                              personId: ob.personId,
                              personName: ob.personName ?? matched?.name ?? 'Person',
                              phone: ob.personPhone ?? matched?.phone,
                              email: ob.personEmail ?? matched?.email,
                              totalRemainingPaise: ob.remainingAmountPaise,
                              obligations: [ob],
                            });
                          }}
                        />
                      )}
                    </View>
                  )}
                </CredCard>
              ))}
            </View>
          )}
        </ScrollView>
      )}
      <PaymentReminderModal target={remindTarget} onClose={() => setRemindTarget(null)} />
    </SafeAreaView>
  );
}
