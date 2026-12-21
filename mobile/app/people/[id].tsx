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
import { ArrowLeft, Bell, Mail, Pencil, Phone } from 'lucide-react-native';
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
import { PaymentReminderModal } from '@/components/PaymentReminderModal';
import { apiFetch } from '@/lib/api';
import { formatDateIN } from '@/lib/paise';
import type { PaymentReminderTarget } from '@/lib/payment-reminder';
import { FONTS } from '@/theme/tokens';
import type { ObligationDTO, PersonDetailDTO } from '@/types/finance';

export default function PersonDetailScreen() {
  const params = useLocalSearchParams<{
    id?: string | string[];
    openRemind?: string | string[];
  }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const openRemindParam = Array.isArray(params.openRemind)
    ? params.openRemind[0]
    : params.openRemind;
  const autoRemindOpenedRef = React.useRef(false);
  const router = useRouter();
  const { colors, refreshCounter, openModal, showToast } = useApp();
  const [detail, setDetail] = React.useState<PersonDetailDTO | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [remindTarget, setRemindTarget] = React.useState<PaymentReminderTarget | null>(null);

  const load = React.useCallback(
    async (isRefresh = false) => {
      if (!id) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      setError(null);
      try {
        const res = await apiFetch<PersonDetailDTO>(`/api/people/${id}`);
        setDetail(res);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to load person details.';
        setError(message);
        showToast(message, 'danger');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, showToast],
  );

  React.useEffect(() => {
    void load(false);
  }, [load, refreshCounter]);

  const obligations = React.useMemo<ObligationDTO[]>(() => {
    if (!detail) return [];
    const legacy = (detail as unknown as { obligations?: ObligationDTO[] }).obligations;
    if (Array.isArray(legacy)) return legacy;
    const lent = Array.isArray(detail.lendingRecords) ? detail.lendingRecords : [];
    const borrowed = Array.isArray(detail.borrowingRecords) ? detail.borrowingRecords : [];
    return [...lent, ...borrowed].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [detail]);

  const transactions = Array.isArray(detail?.transactions) ? detail.transactions : [];

  React.useEffect(() => {
    if (
      openRemindParam === '1' &&
      detail &&
      (detail.outstandingReceivablesPaise ?? 0) > 0 &&
      !autoRemindOpenedRef.current
    ) {
      autoRemindOpenedRef.current = true;
      setRemindTarget({
        personId: detail.person.id,
        personName: detail.person.name,
        phone: detail.person.phone,
        email: detail.person.email,
        totalRemainingPaise: detail.outstandingReceivablesPaise ?? 0,
        obligations: obligations.filter((o) => o.direction === 'lent'),
      });
    }
  }, [openRemindParam, detail, obligations]);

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
            {detail?.person?.name ?? (loading ? 'Loading...' : 'Person')}
          </EditorialHeading>
        </View>
        {detail && (
          <Pressable
            onPress={() =>
              openModal('edit_person', {
                editPerson: {
                  id: detail.person.id,
                  name: detail.person.name,
                  phone: detail.person.phone,
                  email: detail.person.email,
                  description: detail.person.description,
                  notes: detail.person.notes,
                },
              })
            }
            accessibilityLabel="Edit person"
            style={{
              height: 36,
              paddingHorizontal: 10,
              borderWidth: 1,
              borderColor: colors.borderStrong,
              backgroundColor: colors.surface,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Pencil size={13} color={colors.ink} />
            <Text style={{ fontFamily: FONTS.monoBold, fontSize: 10.5, color: colors.ink }}>
              EDIT
            </Text>
          </Pressable>
        )}
      </View>

      {loading && !detail ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={colors.ink} />
        </View>
      ) : !detail ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
          <Text style={{ fontFamily: FONTS.sansRegular, color: colors.inkSecondary, textAlign: 'center' }}>
            {error || 'Person not found.'}
          </Text>
          <NeoPopButton title="Retry" size="sm" variant="secondary" onPress={() => void load(true)} />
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
          {/* Contact Info Strip */}
          {(detail.person.phone || detail.person.email || detail.person.description) && (
            <CredCard style={{ padding: 12, gap: 6 }}>
              {detail.person.description ? (
                <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12.5, color: colors.inkSecondary }}>
                  {detail.person.description}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {detail.person.phone ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Phone size={12} color={colors.inkMuted} />
                    <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 11.5, color: colors.ink }}>
                      {detail.person.phone}
                    </Text>
                  </View>
                ) : null}
                {detail.person.email ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Mail size={12} color={colors.inkMuted} />
                    <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 11.5, color: colors.ink }}>
                      {detail.person.email}
                    </Text>
                  </View>
                ) : null}
              </View>
            </CredCard>
          )}

          {/* Independent Receivables & Payables (Never offset) */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <CredCard accentCorners style={{ flex: 1, padding: 14, gap: 5 }}>
              <Kicker color={colors.income}>OWES YOU</Kicker>
              <MoneyText paise={detail.outstandingReceivablesPaise ?? 0} tone="income" size={18} />
              <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 11, color: colors.inkMuted }}>
                {detail.activeLendingCount ?? 0} active lending
              </Text>
            </CredCard>
            <CredCard accentCorners style={{ flex: 1, padding: 14, gap: 5 }}>
              <Kicker color={colors.warning}>YOU OWE</Kicker>
              <MoneyText paise={detail.outstandingPayablesPaise ?? 0} tone="warning" size={18} />
              <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 11, color: colors.inkMuted }}>
                {detail.activeBorrowingCount ?? 0} active borrowing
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

          {(detail.outstandingReceivablesPaise ?? 0) > 0 && (
            <NeoPopButton
              title={`Send Payment Reminder to ${detail.person.name}`}
              size="sm"
              variant="secondary"
              icon={<Bell size={14} color={colors.income} />}
              onPress={() =>
                setRemindTarget({
                  personId: detail.person.id,
                  personName: detail.person.name,
                  phone: detail.person.phone,
                  email: detail.person.email,
                  totalRemainingPaise: detail.outstandingReceivablesPaise ?? 0,
                  obligations: obligations.filter((o) => o.direction === 'lent'),
                })
              }
            />
          )}

          {/* Obligations */}
          <View style={{ gap: 10 }}>
            <Kicker>OBLIGATIONS ({obligations.length})</Kicker>
            {obligations.length === 0 ? (
              <CredCard style={{ padding: 18 }}>
                <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 13, color: colors.inkSecondary }}>
                  No lending or borrowing obligations with {detail.person.name} yet.
                </Text>
              </CredCard>
            ) : (
              obligations.map((ob) => (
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
                      label={(ob.status || 'active').replace('_', ' ')}
                      tone={ob.status === 'settled' ? 'success' : ob.status === 'overdue' ? 'danger' : 'warning'}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Kicker>REMAINING</Kicker>
                      <MoneyText
                        paise={ob.remainingAmountPaise ?? 0}
                        tone={ob.direction === 'lent' ? 'income' : 'warning'}
                        size={16}
                      />
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Kicker>ORIGINAL</Kicker>
                      <MoneyText paise={ob.originalAmountPaise ?? 0} tone="muted" size={13} />
                    </View>
                  </View>
                  {(ob.remainingAmountPaise ?? 0) > 0 && (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <NeoPopButton
                        title="Record Repayment"
                        size="sm"
                        variant="secondary"
                        onPress={() => openModal('repayment', { obligationId: ob.id, personId: detail.person.id })}
                        style={{ flex: 1 }}
                      />
                      {ob.direction === 'lent' && (
                        <NeoPopButton
                          title="Remind"
                          size="sm"
                          variant="outline"
                          icon={<Bell size={13} color={colors.ink} />}
                          onPress={() =>
                            setRemindTarget({
                              personId: detail.person.id,
                              personName: detail.person.name,
                              phone: detail.person.phone,
                              email: detail.person.email,
                              totalRemainingPaise: ob.remainingAmountPaise ?? 0,
                              obligations: [ob],
                            })
                          }
                        />
                      )}
                    </View>
                  )}
                </CredCard>
              ))
            )}
          </View>

          {/* Transactions */}
          {transactions.length > 0 && (
            <View style={{ gap: 10 }}>
              <Kicker>HISTORY ({transactions.length})</Kicker>
              <CredCard>
                {transactions.map((tx, idx) => (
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
      <PaymentReminderModal target={remindTarget} onClose={() => setRemindTarget(null)} />
    </SafeAreaView>
  );
}
