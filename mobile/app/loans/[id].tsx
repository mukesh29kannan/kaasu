import * as React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, X } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import {
  CredBadge,
  CredCard,
  CredInput,
  EditorialHeading,
  Kicker,
  MoneyText,
  NeoPopButton,
} from '@/components/CredUI';
import { TransactionItem } from '@/components/TransactionItem';
import { DatePickerField } from '@/components/DatePickerField';
import { apiFetch, ApiError, createIdempotencyKey } from '@/lib/api';
import { formatDateIN, paiseToRupeeString, toISODateIST } from '@/lib/paise';
import { FONTS } from '@/theme/tokens';
import type { AccountDTO, LoanDetailDTO, LoanInstallmentDTO } from '@/types/finance';

export default function LoanDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const { colors, copy, refreshCounter, triggerRefresh, showToast } = useApp();
  const [detail, setDetail] = React.useState<LoanDetailDTO | null>(null);
  const [accounts, setAccounts] = React.useState<AccountDTO[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);

  // Payment Sheet State
  const [paySheetOpen, setPaySheetOpen] = React.useState(false);
  const [targetInstallment, setTargetInstallment] = React.useState<LoanInstallmentDTO | null>(null);
  const [isPrepayment, setIsPrepayment] = React.useState(false);
  const [accountId, setAccountId] = React.useState('');
  const [amountRupees, setAmountRupees] = React.useState('');
  const [principalRupees, setPrincipalRupees] = React.useState('');
  const [interestRupees, setInterestRupees] = React.useState('');
  const [payDate, setPayDate] = React.useState(() => toISODateIST());
  const [submitting, setSubmitting] = React.useState(false);

  const load = React.useCallback(
    async (isRefresh = false) => {
      if (!id) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      try {
        const [dRes, aRes] = await Promise.all([
          apiFetch<LoanDetailDTO>(`/api/loans/${id}`),
          apiFetch<AccountDTO[]>('/api/accounts'),
        ]);
        setDetail(dRes);
        const active = aRes.filter((a) => !a.isArchived);
        setAccounts(active);
        setAccountId((prev) => prev || active.find((a) => a.isDefault)?.id || active[0]?.id || '');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to load loan details', 'danger');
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

  function openPaySheet(inst: LoanInstallmentDTO | null, prepay = false) {
    setTargetInstallment(inst);
    setIsPrepayment(prepay);
    setAmountRupees(inst ? paiseToRupeeString(inst.remainingAmountPaise) : '');
    setPrincipalRupees(
      inst?.principalComponentPaise !== null && inst?.principalComponentPaise !== undefined
        ? paiseToRupeeString(inst.principalComponentPaise)
        : '',
    );
    setInterestRupees(
      inst?.interestComponentPaise !== null && inst?.interestComponentPaise !== undefined
        ? paiseToRupeeString(inst.interestComponentPaise)
        : '',
    );
    setPayDate(toISODateIST());
    setPaySheetOpen(true);
  }

  async function handleRecordPayment() {
    if (!id || !accountId || !amountRupees.trim()) {
      showToast('Select an account and enter amount', 'danger');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/loans/${id}/installments`, {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(),
        body: JSON.stringify({
          installmentId: targetInstallment?.id ?? null,
          accountId,
          amountRupees: amountRupees.trim(),
          date: payDate,
          principalComponentRupees: principalRupees.trim() || null,
          interestComponentRupees: interestRupees.trim() || null,
          isPrepayment,
        }),
      });
      showToast(copy.toasts.emiPaid);
      setPaySheetOpen(false);
      triggerRefresh();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not record payment', 'danger');
    } finally {
      setSubmitting(false);
    }
  }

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
          <Kicker>{detail?.loan.lender?.toUpperCase() ?? 'LOAN DETAIL'}</Kicker>
          <EditorialHeading size={21}>{detail?.loan.name ?? 'Loading...'}</EditorialHeading>
        </View>
      </View>

      {loading && !detail ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={colors.ink} />
        </View>
      ) : !detail ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: FONTS.sansRegular, color: colors.inkSecondary }}>Loan not found.</Text>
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
          <CredCard accentCorners style={{ padding: 18, gap: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Kicker>OUTSTANDING PRINCIPAL</Kicker>
              <CredBadge
                label={detail.loan.status}
                tone={detail.loan.status === 'closed' ? 'success' : 'warning'}
              />
            </View>
            {detail.loan.outstandingPrincipalPaise !== null &&
            detail.loan.outstandingPrincipalPaise !== undefined ? (
              <MoneyText paise={detail.loan.outstandingPrincipalPaise} serif size={30} />
            ) : (
              <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 15, color: colors.inkSecondary }}>
                Unknown principal split (honest tracking)
              </Text>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.divider }}>
              <View>
                <Kicker>ORIGINAL PRINCIPAL</Kicker>
                <MoneyText paise={detail.loan.principalPaise} size={14} tone="muted" />
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Kicker>TOTAL PAID</Kicker>
                <MoneyText paise={detail.loan.totalPaidPaise} size={14} tone="income" />
              </View>
            </View>
            {detail.loan.status === 'active' && (
              <NeoPopButton
                title="Record Prepayment / Ad-hoc EMI"
                size="sm"
                variant="secondary"
                onPress={() => openPaySheet(null, true)}
              />
            )}
          </CredCard>

          {/* Installment Schedule */}
          <View style={{ gap: 10 }}>
            <Kicker>INSTALLMENT SCHEDULE ({detail.installments.length})</Kicker>
            {detail.installments.length === 0 ? (
              <CredCard style={{ padding: 16 }}>
                <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 13, color: colors.inkSecondary }}>
                  No automated schedule generated for this loan. Use Record Prepayment / Ad-hoc EMI above.
                </Text>
              </CredCard>
            ) : (
              <CredCard>
                {detail.installments.map((inst, idx) => (
                  <View
                    key={inst.id}
                    style={{
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderTopColor: colors.divider,
                      padding: 14,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 14, color: colors.ink }}>
                          EMI #{inst.installmentNumber}
                        </Text>
                        <CredBadge
                          label={inst.status.replace('_', ' ')}
                          tone={
                            inst.status === 'paid'
                              ? 'success'
                              : inst.status === 'overdue'
                                ? 'danger'
                                : 'muted'
                          }
                        />
                      </View>
                      <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 11, color: colors.inkMuted }}>
                        Due {formatDateIN(inst.dueDate)}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <MoneyText
                        paise={inst.status === 'paid' ? inst.paidAmountPaise : inst.remainingAmountPaise}
                        size={14}
                        tone={inst.status === 'paid' ? 'income' : inst.status === 'overdue' ? 'expense' : 'default'}
                      />
                      {inst.status !== 'paid' && inst.status !== 'cancelled' && (
                        <NeoPopButton
                          title="Pay"
                          size="sm"
                          onPress={() => openPaySheet(inst, false)}
                        />
                      )}
                    </View>
                  </View>
                ))}
              </CredCard>
            )}
          </View>

          {/* Payment History */}
          {detail.payments.length > 0 && (
            <View style={{ gap: 10 }}>
              <Kicker>PAYMENT HISTORY ({detail.payments.length})</Kicker>
              <CredCard>
                {detail.payments.map((tx, idx) => (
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

      {/* Native EMI Payment Sheet */}
      <Modal
        visible={paySheetOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setPaySheetOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.72)' }}
        >
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopWidth: 1,
              borderColor: colors.borderStrong,
              padding: 20,
              paddingBottom: 34,
              gap: 14,
              maxHeight: '85%',
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <Kicker>{isPrepayment ? 'PREPAYMENT' : `INSTALLMENT #${targetInstallment?.installmentNumber}`}</Kicker>
                <EditorialHeading size={20}>Record EMI Payment</EditorialHeading>
              </View>
              <Pressable onPress={() => setPaySheetOpen(false)} hitSlop={10}>
                <X size={20} color={colors.ink} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
              <View style={{ gap: 6 }}>
                <Kicker>PAY FROM ACCOUNT</Kicker>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {accounts.map((acc) => {
                    const active = acc.id === accountId;
                    return (
                      <Pressable
                        key={acc.id}
                        onPress={() => setAccountId(acc.id)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderWidth: 1,
                          borderColor: active ? colors.ink : colors.border,
                          backgroundColor: active ? colors.ink : colors.bg,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: FONTS.sansSemiBold,
                            fontSize: 12,
                            color: active ? colors.bg : colors.inkSecondary,
                          }}
                        >
                          {acc.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              <CredInput
                label="Payment Amount (₹)"
                requiredMark
                keyboardType="decimal-pad"
                value={amountRupees}
                onChangeText={setAmountRupees}
                placeholder="0.00"
              />
              <DatePickerField
                label="Payment Date"
                requiredMark
                value={payDate}
                onChange={setPayDate}
                disabled={submitting}
              />
              <CredInput
                label="Principal Component (₹, optional)"
                monoTag="LEAVE BLANK IF UNKNOWN"
                keyboardType="decimal-pad"
                value={principalRupees}
                onChangeText={setPrincipalRupees}
                placeholder="Optional"
              />
              <CredInput
                label="Interest Component (₹, optional)"
                monoTag="COUNTS AS EXPENSE"
                keyboardType="decimal-pad"
                value={interestRupees}
                onChangeText={setInterestRupees}
                placeholder="Optional"
              />

              <NeoPopButton
                title="Confirm Payment"
                onPress={() => void handleRecordPayment()}
                loading={submitting}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
