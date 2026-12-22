import * as React from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { BookUser, X } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { apiFetch, createIdempotencyKey } from '@/lib/api';
import { pickNativeContact } from '@/lib/contacts-picker';
import { isLikelyNetworkError, readCachedJson, writeCachedJson } from '@/lib/offline-queue';
import { getAndroidSmsBridge } from '@/lib/widget-sync';
import {
  formatPaise,
  getCreditCardOutstandingPaise,
  paiseToRupeeString,
  toISODateIST,
} from '@/lib/paise';
import { CredInput, EditorialHeading, Kicker, NeoPopButton } from '@/components/CredUI';
import { FONTS } from '@/theme/tokens';
import type {
  AccountDTO,
  AccountType,
  CategoryDTO,
  ObligationDTO,
  PersonBalanceSummary,
} from '@/types/finance';

function PickerChips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ id: string; label: string }>;
  value: string;
  onChange: (id: string) => void;
}) {
  const { colors } = useApp();
  return (
    <View style={{ gap: 8 }}>
      <Text
        style={{
          fontFamily: FONTS.sansBold,
          fontSize: 10.5,
          letterSpacing: 1.4,
          textTransform: 'uppercase',
          color: colors.inkSecondary,
        }}
      >
        {label}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <Pressable
              key={opt.id}
              onPress={() => onChange(opt.id)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderWidth: 1,
                borderColor: active ? colors.ink : colors.border,
                backgroundColor: active ? colors.ink : colors.bg,
              }}
            >
              <Text
                style={{
                  fontFamily: FONTS.monoBold,
                  fontSize: 11,
                  letterSpacing: 0.6,
                  color: active ? colors.bg : colors.inkSecondary,
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function QuickActionModals() {
  const {
    activeModal,
    modalSelection,
    closeModal,
    triggerRefresh,
    showToast,
    enqueueOfflineAction,
    colors,
    copy,
    isLocked,
    isAppObscured,
  } = useApp();

  const [accounts, setAccounts] = React.useState<AccountDTO[]>([]);
  const [categories, setCategories] = React.useState<CategoryDTO[]>([]);
  const [people, setPeople] = React.useState<PersonBalanceSummary[]>([]);
  const [obligations, setObligations] = React.useState<ObligationDTO[]>([]);
  const [loadingLookups, setLoadingLookups] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [duplicateReview, setDuplicateReview] = React.useState<string | null>(null);

  // Transaction state
  const [txTab, setTxTab] = React.useState<'expense' | 'income' | 'transfer' | 'adjustment'>(
    'expense',
  );
  const [amount, setAmount] = React.useState('');
  const [desc, setDesc] = React.useState('');
  const [date, setDate] = React.useState(() => toISODateIST());
  const [accountId, setAccountId] = React.useState('');
  const [toAccountId, setToAccountId] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [notes, setNotes] = React.useState('');

  // Account / Credit Card state
  const [accName, setAccName] = React.useState('');
  const [accType, setAccType] = React.useState<AccountType>('bank');
  const [accOpening, setAccOpening] = React.useState('0');
  const [accInst, setAccInst] = React.useState('');
  const [accLast4, setAccLast4] = React.useState('');
  const [cardLimit, setCardLimit] = React.useState('');
  const [cardBillingDay, setCardBillingDay] = React.useState('');
  const [cardDueDay, setCardDueDay] = React.useState('');
  const [selectedCardId, setSelectedCardId] = React.useState('');

  // Person / Obligation / Loan state
  const [personName, setPersonName] = React.useState('');
  const [personPhone, setPersonPhone] = React.useState('');
  const [personEmail, setPersonEmail] = React.useState('');
  const [personDesc, setPersonDesc] = React.useState('');
  const [pickingContact, setPickingContact] = React.useState(false);
  const [selectedPersonId, setSelectedPersonId] = React.useState('');
  const [selectedObId, setSelectedObId] = React.useState('');
  const [expectedDue, setExpectedDue] = React.useState('');
  const [loanLender, setLoanLender] = React.useState('');
  const [loanName, setLoanName] = React.useState('');
  const [loanPrincipal, setLoanPrincipal] = React.useState('');
  const [loanRate, setLoanRate] = React.useState('');
  const [loanTenure, setLoanTenure] = React.useState('');
  const [loanFirstEmi, setLoanFirstEmi] = React.useState('');

  const isTxModal =
    activeModal === 'expense' ||
    activeModal === 'income' ||
    activeModal === 'transfer' ||
    activeModal === 'adjustment';

  React.useEffect(() => {
    if (!activeModal) return;
    setDuplicateReview(null);
    setAmount(modalSelection.amount ?? '');
    setDesc(modalSelection.description ?? '');
    setNotes(modalSelection.notes ?? '');
    setDate(toISODateIST());
    setAccName('');
    setAccType('bank');
    setAccOpening('0');
    setAccInst('');
    setAccLast4('');
    setCardLimit('');
    setCardBillingDay('');
    setCardDueDay('');
    setPersonName(activeModal === 'edit_person' ? (modalSelection.editPerson?.name ?? '') : '');
    setPersonPhone(activeModal === 'edit_person' ? (modalSelection.editPerson?.phone ?? '') : '');
    setPersonEmail(activeModal === 'edit_person' ? (modalSelection.editPerson?.email ?? '') : '');
    setPersonDesc(
      activeModal === 'edit_person' ? (modalSelection.editPerson?.description ?? '') : '',
    );
    if (activeModal === 'edit_person') {
      setNotes(modalSelection.editPerson?.notes ?? '');
    }
    setExpectedDue('');
    setLoanLender('');
    setLoanName('');
    setLoanPrincipal('');
    setLoanRate('');
    setLoanTenure('');
    setLoanFirstEmi('');
    setCategoryId(modalSelection.categoryId ?? '');
    setToAccountId('');

    if (
      activeModal === 'expense' ||
      activeModal === 'income' ||
      activeModal === 'transfer' ||
      activeModal === 'adjustment'
    ) {
      setTxTab(activeModal);
    }

    const needsAccounts =
      isTxModal ||
      activeModal === 'card_bill' ||
      activeModal === 'lend' ||
      activeModal === 'borrow' ||
      activeModal === 'repayment';
    const needsCategories = isTxModal;
    const needsPeople = activeModal === 'lend' || activeModal === 'borrow';
    const needsObligations = activeModal === 'repayment';

    if (!needsAccounts && !needsCategories && !needsPeople && !needsObligations) {
      setLoadingLookups(false);
      return;
    }

    let alive = true;
    setLoadingLookups(true);
    (async () => {
      try {
        const tasks: Array<Promise<void>> = [];
        if (needsAccounts) {
          tasks.push(
            apiFetch<AccountDTO[]>('/api/accounts')
              .then((list) => {
                void writeCachedJson('accounts', list);
                return list;
              })
              .catch(async (err) => {
                const cached = await readCachedJson<AccountDTO[]>('accounts');
                if (cached) return cached;
                throw err;
              })
              .then((list) => {
                if (!alive) return;
                setAccounts(list);
                const def =
                  modalSelection.accountId ||
                  list.find((a) => a.isDefault)?.id ||
                  list[0]?.id ||
                  '';
                setAccountId(def);
                const cards = list.filter((a) => a.type === 'credit_card');
                const pickedCard = modalSelection.cardId || cards[0]?.id || '';
                setSelectedCardId(pickedCard);
                if (activeModal === 'card_bill') {
                  const liquid = list.filter((a) => a.type !== 'credit_card');
                  setAccountId(liquid.find((a) => a.isDefault)?.id || liquid[0]?.id || '');
                }
              }),
          );
        }
        if (needsCategories) {
          tasks.push(
            apiFetch<CategoryDTO[]>('/api/categories')
              .then((list) => {
                void writeCachedJson('categories', list);
                return list;
              })
              .catch(async (err) => {
                const cached = await readCachedJson<CategoryDTO[]>('categories');
                if (cached) return cached;
                throw err;
              })
              .then((list) => {
                if (alive) setCategories(list);
              }),
          );
        }
        if (needsPeople) {
          tasks.push(
            apiFetch<PersonBalanceSummary[]>('/api/people')
              .then((list) => {
                void writeCachedJson('people', list);
                return list;
              })
              .catch(async (err) => {
                const cached = await readCachedJson<PersonBalanceSummary[]>('people');
                if (cached) return cached;
                throw err;
              })
              .then((list) => {
                if (!alive) return;
                setPeople(list);
                setSelectedPersonId(modalSelection.personId || list[0]?.person.id || '');
              }),
          );
        }
        if (needsObligations) {
          tasks.push(
            Promise.all([
              apiFetch<ObligationDTO[]>('/api/lending'),
              apiFetch<ObligationDTO[]>('/api/borrowing'),
            ]).then(([lent, borrowed]) => {
              if (!alive) return;
              const open = [...lent, ...borrowed].filter(
                (o) =>
                  o.remainingAmountPaise > 0 &&
                  (!modalSelection.personId || o.personId === modalSelection.personId),
              );
              setObligations(open);
              setSelectedObId(modalSelection.obligationId || open[0]?.id || '');
            }),
          );
        }
        await Promise.all(tasks);
      } catch (err) {
        if (alive) {
          showToast(err instanceof Error ? err.message : 'Could not load options', 'danger');
        }
      } finally {
        if (alive) setLoadingLookups(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [activeModal, modalSelection, isTxModal, showToast]);

  const submitTransaction = async () => {
    if (!amount.trim() || !accountId) {
      showToast('Enter amount and account', 'danger');
      return;
    }
    const idempotencyKey = createIdempotencyKey();
    const body = JSON.stringify({
      type: txTab,
      amountRupees: amount.trim(),
      date: date.trim() || toISODateIST(),
      accountId,
      toAccountId: txTab === 'transfer' ? toAccountId || null : null,
      categoryId: txTab === 'expense' || txTab === 'income' ? categoryId || null : null,
      description:
        desc.trim() ||
        {
          expense: 'Expense',
          income: 'Income',
          transfer: 'Transfer',
          adjustment: 'Balance correction',
        }[txTab],
      notes: notes.trim(),
    });
    setSubmitting(true);
    let attemptedWrite = false;
    try {
      if (modalSelection.importedSms && (txTab === 'expense' || txTab === 'income')) {
        const review = JSON.stringify({
          type: txTab,
          accountId,
          amountRupees: amount.trim(),
          date: date.trim() || toISODateIST(),
        });
        if (duplicateReview !== review) {
          const result = await apiFetch<{ possibleDuplicate: boolean }>(
            '/api/transactions/possible-duplicate',
            { method: 'POST', body: review },
          );
          if (result.possibleDuplicate) {
            Alert.alert(
              'Possible duplicate',
              'A transaction with this amount, account, type and date is already recorded. Check Activity, or press Save again only if it is a different transaction.',
              [{ text: 'OK', onPress: () => setDuplicateReview(review) }],
            );
            return;
          }
        }
      }
      attemptedWrite = true;
      await apiFetch('/api/transactions', {
        method: 'POST',
        idempotencyKey,
        body,
      });
      showToast(
        txTab === 'expense'
          ? copy.toasts.expenseSaved
          : txTab === 'income'
            ? copy.toasts.incomeSaved
            : txTab === 'transfer'
              ? copy.toasts.transferSaved
              : copy.toasts.adjustmentSaved,
      );
      if (modalSelection.smsAlertId) {
        try {
          getAndroidSmsBridge()?.dismissAlert(modalSelection.smsAlertId);
        } catch {
          // Non-blocking
        }
      }
      triggerRefresh();
      closeModal();
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        if (!attemptedWrite) {
          showToast('Connect to check this SMS for duplicates before saving.', 'danger');
          return;
        }
        const tag = txTab.charAt(0).toUpperCase() + txTab.slice(1);
        try {
          await enqueueOfflineAction({
            path: '/api/transactions',
            method: 'POST',
            body,
            idempotencyKey,
            label: `${tag} · ₹${amount.trim()} · ${desc.trim()}`,
          });
        } catch {
          showToast('Could not save locally. Keep this entry and retry when connected.', 'danger');
          return;
        }
        if (modalSelection.smsAlertId) {
          try {
            getAndroidSmsBridge()?.dismissAlert(modalSelection.smsAlertId);
          } catch {
            // Non-blocking
          }
        }
        showToast('Saved offline — will sync automatically');
        closeModal();
        return;
      }
      showToast(err instanceof Error ? err.message : 'Failed to save transaction', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const submitAccount = async (forceCard: boolean) => {
    if (!accName.trim()) {
      showToast('Name is required', 'danger');
      return;
    }
    const finalType: AccountType = forceCard ? 'credit_card' : accType;
    const rawOpening = accOpening.trim().replace(/^₹/, '').replace(/,/g, '');
    const openingBalanceRupees =
      forceCard && rawOpening && !/^0+(?:\.0+)?$/.test(rawOpening.replace(/^-/, ''))
        ? `-${rawOpening.replace(/^-/, '')}`
        : rawOpening || '0';

    setSubmitting(true);
    try {
      await apiFetch('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({
          name: accName.trim(),
          type: finalType,
          openingBalanceRupees,
          institution: accInst.trim(),
          last4: accLast4.trim(),
          creditLimitRupees: finalType === 'credit_card' ? cardLimit.trim() || null : null,
          billingDay: finalType === 'credit_card' ? cardBillingDay.trim() || null : null,
          dueDay: finalType === 'credit_card' ? cardDueDay.trim() || null : null,
          isDefault: false,
        }),
      });
      showToast(finalType === 'credit_card' ? copy.toasts.cardAdded : 'Account added');
      triggerRefresh();
      closeModal();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create account', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const submitCardBill = async () => {
    const card = accounts.find((a) => a.id === selectedCardId);
    if (!card || !accountId || !amount.trim()) {
      showToast('Select card, bank account, and amount', 'danger');
      return;
    }
    const idempotencyKey = createIdempotencyKey();
    const body = JSON.stringify({
      type: 'transfer',
      amountRupees: amount.trim(),
      date: date.trim() || toISODateIST(),
      accountId,
      toAccountId: card.id,
      description: `Card bill payment — ${card.name}`,
      notes: notes.trim(),
    });
    setSubmitting(true);
    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        idempotencyKey,
        body,
      });
      showToast(copy.toasts.cardBillPaid);
      triggerRefresh();
      closeModal();
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        try {
          await enqueueOfflineAction({
            path: '/api/transactions',
            method: 'POST',
            body,
            idempotencyKey,
            label: `Card Bill · ₹${amount.trim()} · ${card.name}`,
          });
        } catch {
          showToast('Could not save locally. Keep this entry and retry when connected.', 'danger');
          return;
        }
        showToast('Saved offline — will sync automatically');
        closeModal();
        return;
      }
      showToast(err instanceof Error ? err.message : 'Bill payment failed', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePickFromContacts = async () => {
    setPickingContact(true);
    try {
      const picked = await pickNativeContact();
      if (!picked) return;
      if (picked.name) setPersonName(picked.name);
      if (picked.phone) setPersonPhone(picked.phone);
      if (picked.email) setPersonEmail(picked.email);
      showToast(`Imported ${picked.name || 'contact'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not access contacts', 'danger');
    } finally {
      setPickingContact(false);
    }
  };

  const submitPerson = async () => {
    if (!personName.trim()) {
      showToast('Person name is required', 'danger');
      return;
    }
    const isEdit = activeModal === 'edit_person' && Boolean(modalSelection.editPerson?.id);
    setSubmitting(true);
    try {
      await apiFetch(isEdit ? `/api/people/${modalSelection.editPerson!.id}` : '/api/people', {
        method: isEdit ? 'PATCH' : 'POST',
        body: JSON.stringify({
          name: personName.trim(),
          phone: personPhone.trim(),
          email: personEmail.trim(),
          description: personDesc.trim(),
          notes: notes.trim(),
        }),
      });
      showToast(isEdit ? 'Person details updated' : 'Person added to ledger');
      triggerRefresh();
      closeModal();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : isEdit
            ? 'Failed to update person'
            : 'Failed to add person',
        'danger',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const submitObligation = async (direction: 'lent' | 'borrowed') => {
    if (!selectedPersonId || !accountId || !amount.trim()) {
      showToast('Select person, account, and amount', 'danger');
      return;
    }
    const idempotencyKey = createIdempotencyKey();
    const path = direction === 'lent' ? '/api/lending' : '/api/borrowing';
    const body = JSON.stringify({
      personId: selectedPersonId,
      accountId,
      amountRupees: amount.trim(),
      date: date.trim() || toISODateIST(),
      expectedRepaymentDate: expectedDue.trim() || null,
      notes: notes.trim(),
    });
    const personLabel =
      people.find((p) => p.person.id === selectedPersonId)?.person.name ?? 'Person';
    setSubmitting(true);
    try {
      await apiFetch(path, {
        method: 'POST',
        idempotencyKey,
        body,
      });
      showToast(direction === 'lent' ? copy.toasts.lendSaved : copy.toasts.borrowSaved);
      triggerRefresh();
      closeModal();
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        try {
          await enqueueOfflineAction({
            path,
            method: 'POST',
            body,
            idempotencyKey,
            label: `${direction === 'lent' ? 'Lent' : 'Borrowed'} · ₹${amount.trim()} · ${personLabel}`,
          });
        } catch {
          showToast('Could not save locally. Keep this entry and retry when connected.', 'danger');
          return;
        }
        showToast('Saved offline — will sync automatically');
        closeModal();
        return;
      }
      showToast(err instanceof Error ? err.message : 'Failed to record obligation', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const submitRepayment = async () => {
    const ob = obligations.find((o) => o.id === selectedObId);
    if (!ob || !accountId || !amount.trim()) {
      showToast('Select obligation, account, and amount', 'danger');
      return;
    }
    const idempotencyKey = createIdempotencyKey();
    const body = JSON.stringify({
      obligationId: ob.id,
      accountId,
      amountRupees: amount.trim(),
      date: date.trim() || toISODateIST(),
      notes: notes.trim(),
    });
    setSubmitting(true);
    try {
      await apiFetch('/api/repayments', {
        method: 'POST',
        idempotencyKey,
        body,
      });
      showToast(ob.direction === 'lent' ? copy.toasts.repayReceived : copy.toasts.repayPaid);
      triggerRefresh();
      closeModal();
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        try {
          await enqueueOfflineAction({
            path: '/api/repayments',
            method: 'POST',
            body,
            idempotencyKey,
            label: `Repayment · ₹${amount.trim()} · ${ob.personName ?? 'Person'}`,
          });
        } catch {
          showToast('Could not save locally. Keep this entry and retry when connected.', 'danger');
          return;
        }
        showToast('Saved offline — will sync automatically');
        closeModal();
        return;
      }
      showToast(err instanceof Error ? err.message : 'Repayment failed', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const submitLoan = async () => {
    if (!loanLender.trim() || !loanName.trim() || !loanPrincipal.trim()) {
      showToast('Lender, loan name, and principal are required', 'danger');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/loans', {
        method: 'POST',
        body: JSON.stringify({
          lender: loanLender.trim(),
          name: loanName.trim(),
          loanType: 'personal',
          principalRupees: loanPrincipal.trim(),
          interestRatePercent: loanRate.trim() || null,
          interestType: loanRate.trim() ? 'reducing' : 'unknown',
          startDate: date.trim() || toISODateIST(),
          tenureMonths: loanTenure.trim() || null,
          firstEmiDate: loanFirstEmi.trim() || null,
          notes: notes.trim(),
        }),
      });
      showToast('Loan created');
      triggerRefresh();
      closeModal();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create loan', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeModal || isLocked || isAppObscured) return null;

  const creditCards = accounts.filter((a) => a.type === 'credit_card');
  const liquidAccounts = accounts.filter((a) => a.type !== 'credit_card');
  const activeCard = creditCards.find((c) => c.id === selectedCardId) || creditCards[0] || null;
  const activeCardDue = activeCard
    ? getCreditCardOutstandingPaise(activeCard.currentBalancePaise)
    : 0;
  const activeOb = obligations.find((o) => o.id === selectedObId) || obligations[0] || null;
  const filteredCats = categories.filter(
    (c) => c.kind === (txTab === 'income' ? 'income' : 'expense'),
  );

  const titleMap: Record<NonNullable<typeof activeModal>, { kicker: string; title: string }> = {
    expense: { kicker: 'TRANSACTION', title: 'Record Entry' },
    income: { kicker: 'TRANSACTION', title: 'Record Entry' },
    transfer: { kicker: 'TRANSACTION', title: 'Record Entry' },
    adjustment: { kicker: 'TRANSACTION', title: 'Record Entry' },
    account: { kicker: 'NEW ACCOUNT', title: 'Add Account' },
    credit_card: { kicker: 'CREDIT CARD', title: 'Add Credit Card' },
    card_bill: { kicker: 'BILL PAYMENT', title: 'Pay Card Bill' },
    person: { kicker: 'CONTACT', title: 'Add Person' },
    edit_person: { kicker: 'CONTACT', title: 'Edit Person' },
    lend: { kicker: 'RECEIVABLE', title: 'Lend Money' },
    borrow: { kicker: 'PAYABLE', title: 'Borrow Money' },
    repayment: { kicker: 'SETTLE', title: 'Record Repayment' },
    loan: { kicker: 'LIABILITY', title: 'Add Loan' },
  };

  const header = titleMap[activeModal];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={closeModal}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.72)' }}
      >
        <View
          style={{
            maxHeight: '90%',
            backgroundColor: colors.surface,
            borderTopWidth: 1,
            borderColor: colors.borderStrong,
          }}
        >
          {/* Sheet Header */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 18,
              paddingVertical: 15,
              borderBottomWidth: 1,
              borderColor: colors.divider,
            }}
          >
            <View>
              <Kicker>{header.kicker}</Kicker>
              <EditorialHeading size={22} style={{ marginTop: 2 }}>
                {header.title}
              </EditorialHeading>
            </View>
            <Pressable
              onPress={closeModal}
              style={{
                width: 36,
                height: 36,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={18} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 38 }}
            keyboardShouldPersistTaps="handled"
          >
            {loadingLookups ? (
              <View style={{ paddingVertical: 32, alignItems: 'center', gap: 10 }}>
                <ActivityIndicator color={colors.ink} />
                <Kicker>LOADING OPTIONS...</Kicker>
              </View>
            ) : isTxModal ? (
              <>
                <View
                  style={{
                    flexDirection: 'row',
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.bg,
                    padding: 3,
                  }}
                >
                  {(['expense', 'income', 'transfer', 'adjustment'] as const).map((t) => {
                    const active = txTab === t;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => setTxTab(t)}
                        style={{
                          flex: 1,
                          paddingVertical: 9,
                          alignItems: 'center',
                          backgroundColor: active ? colors.ink : 'transparent',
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
                          {t === 'adjustment' ? 'Adjust' : t}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <CredInput
                  label="Amount (INR)"
                  monoTag="₹"
                  requiredMark
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  value={amount}
                  onChangeText={setAmount}
                  style={{ fontFamily: FONTS.monoBold, fontSize: 22 }}
                />

                <CredInput
                  label="Description"
                  requiredMark
                  placeholder={
                    txTab === 'income' ? copy.placeholders.income : copy.placeholders.expense
                  }
                  value={desc}
                  onChangeText={setDesc}
                />

                <CredInput
                  label="Date (YYYY-MM-DD)"
                  monoTag="IST"
                  requiredMark
                  value={date}
                  onChangeText={setDate}
                />

                <PickerChips
                  label={txTab === 'transfer' ? 'From Account' : 'Account'}
                  options={accounts.map((a) => ({
                    id: a.id,
                    label: `${a.name} (${formatPaise(a.currentBalancePaise, { showDecimals: false })})`,
                  }))}
                  value={accountId}
                  onChange={setAccountId}
                />

                {txTab === 'transfer' && (
                  <PickerChips
                    label="To Account"
                    options={accounts
                      .filter((a) => a.id !== accountId)
                      .map((a) => ({ id: a.id, label: a.name }))}
                    value={toAccountId}
                    onChange={setToAccountId}
                  />
                )}

                {(txTab === 'expense' || txTab === 'income') && filteredCats.length > 0 && (
                  <PickerChips
                    label="Category"
                    options={[
                      { id: '', label: 'Uncategorized' },
                      ...filteredCats.map((c) => ({ id: c.id, label: c.name })),
                    ]}
                    value={categoryId}
                    onChange={setCategoryId}
                  />
                )}

                <CredInput
                  label="Notes"
                  placeholder="Optional note..."
                  value={notes}
                  onChangeText={setNotes}
                />

                <NeoPopButton
                  title={`Save ${txTab}`}
                  onPress={submitTransaction}
                  loading={submitting}
                />
              </>
            ) : activeModal === 'credit_card' ? (
              <>
                <CredInput
                  label="Card Name"
                  requiredMark
                  placeholder="HDFC Millennia"
                  value={accName}
                  onChangeText={setAccName}
                />
                <CredInput
                  label="Bank / Issuer"
                  placeholder="HDFC Bank / SBI / ICICI"
                  value={accInst}
                  onChangeText={setAccInst}
                />
                <CredInput
                  label="Credit Limit (₹)"
                  monoTag="INR"
                  keyboardType="decimal-pad"
                  placeholder="200000"
                  value={cardLimit}
                  onChangeText={setCardLimit}
                />
                <CredInput
                  label="Current Unpaid Bill (₹)"
                  monoTag="INR"
                  keyboardType="decimal-pad"
                  placeholder="0"
                  value={accOpening}
                  onChangeText={setAccOpening}
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <CredInput
                      label="Last 4"
                      keyboardType="number-pad"
                      maxLength={4}
                      placeholder="4821"
                      value={accLast4}
                      onChangeText={setAccLast4}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <CredInput
                      label="Stmt Day"
                      keyboardType="number-pad"
                      maxLength={2}
                      placeholder="15"
                      value={cardBillingDay}
                      onChangeText={setCardBillingDay}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <CredInput
                      label="Due Day"
                      keyboardType="number-pad"
                      maxLength={2}
                      placeholder="5"
                      value={cardDueDay}
                      onChangeText={setCardDueDay}
                    />
                  </View>
                </View>
                <NeoPopButton
                  title="Add Credit Card"
                  onPress={() => submitAccount(true)}
                  loading={submitting}
                />
              </>
            ) : activeModal === 'card_bill' ? (
              creditCards.length === 0 ? (
                <Text style={{ fontFamily: FONTS.sansRegular, color: colors.inkSecondary }}>
                  Add a credit card first to pay a bill.
                </Text>
              ) : (
                <>
                  <PickerChips
                    label="Credit Card"
                    options={creditCards.map((c) => ({
                      id: c.id,
                      label: `${c.name} (Due ${formatPaise(getCreditCardOutstandingPaise(c.currentBalancePaise), { showDecimals: false })})`,
                    }))}
                    value={activeCard?.id || ''}
                    onChange={(id) => {
                      setSelectedCardId(id);
                      setAmount('');
                    }}
                  />
                  {activeCard && (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.bg,
                        padding: 14,
                      }}
                    >
                      <View>
                        <Kicker>CURRENT OUTSTANDING</Kicker>
                        <Text
                          style={{
                            fontFamily: FONTS.monoBold,
                            fontSize: 18,
                            color: colors.ink,
                            marginTop: 4,
                          }}
                        >
                          {formatPaise(activeCardDue)}
                        </Text>
                      </View>
                      {activeCardDue > 0 && (
                        <NeoPopButton
                          title="Use outstanding amount"
                          variant="secondary"
                          size="sm"
                          onPress={() => setAmount(paiseToRupeeString(activeCardDue))}
                        />
                      )}
                    </View>
                  )}
                  <CredInput
                    label="Payment Amount (₹)"
                    monoTag="INR"
                    requiredMark
                    keyboardType="decimal-pad"
                    placeholder={activeCardDue > 0 ? paiseToRupeeString(activeCardDue) : '0.00'}
                    value={amount}
                    onChangeText={setAmount}
                  />
                  <CredInput
                    label="Payment Date (YYYY-MM-DD)"
                    monoTag="IST"
                    value={date}
                    onChangeText={setDate}
                  />
                  <PickerChips
                    label="Pay From Bank / UPI"
                    options={liquidAccounts.map((a) => ({
                      id: a.id,
                      label: `${a.name} (${formatPaise(a.currentBalancePaise, { showDecimals: false })})`,
                    }))}
                    value={accountId}
                    onChange={setAccountId}
                  />
                  <CredInput
                    label="Notes"
                    placeholder="IMPS / UPI reference"
                    value={notes}
                    onChangeText={setNotes}
                  />
                  <NeoPopButton
                    title="Record payment"
                    onPress={submitCardBill}
                    loading={submitting}
                  />
                </>
              )
            ) : activeModal === 'account' ? (
              <>
                <CredInput
                  label="Account Name"
                  requiredMark
                  placeholder="HDFC Savings"
                  value={accName}
                  onChangeText={setAccName}
                />
                <PickerChips
                  label="Account Type"
                  options={[
                    { id: 'bank', label: 'Bank' },
                    { id: 'upi', label: 'UPI' },
                    { id: 'cash', label: 'Cash' },
                    { id: 'wallet', label: 'Wallet' },
                    { id: 'credit_card', label: 'Credit Card' },
                    { id: 'investment', label: 'Investment' },
                  ]}
                  value={accType}
                  onChange={(v) => setAccType(v as AccountType)}
                />
                <CredInput
                  label="Opening Balance (₹)"
                  monoTag="INR"
                  keyboardType="decimal-pad"
                  value={accOpening}
                  onChangeText={setAccOpening}
                />
                <CredInput
                  label="Institution"
                  placeholder="HDFC / SBI / GPay"
                  value={accInst}
                  onChangeText={setAccInst}
                />
                <CredInput
                  label="Last 4 Digits"
                  keyboardType="number-pad"
                  maxLength={4}
                  placeholder="4821"
                  value={accLast4}
                  onChangeText={setAccLast4}
                />
                <NeoPopButton
                  title="Create Account"
                  onPress={() => submitAccount(false)}
                  loading={submitting}
                />
              </>
            ) : activeModal === 'person' || activeModal === 'edit_person' ? (
              <>
                <NeoPopButton
                  title="Select from Contact List"
                  variant="secondary"
                  size="sm"
                  loading={pickingContact}
                  onPress={() => void handlePickFromContacts()}
                  icon={<BookUser size={15} color={colors.ink} />}
                />
                <CredInput
                  label="Person Name"
                  requiredMark
                  placeholder="Arjun"
                  value={personName}
                  onChangeText={setPersonName}
                />
                <CredInput
                  label="Phone (WhatsApp / SMS)"
                  keyboardType="phone-pad"
                  placeholder="+91 98765 43210"
                  value={personPhone}
                  onChangeText={setPersonPhone}
                />
                <CredInput
                  label="Email"
                  keyboardType="email-address"
                  placeholder="arjun@example.com"
                  value={personEmail}
                  onChangeText={setPersonEmail}
                />
                <CredInput
                  label="Relationship / Context"
                  placeholder="Friend / Colleague / Family"
                  value={personDesc}
                  onChangeText={setPersonDesc}
                />
                <CredInput
                  label="Notes"
                  placeholder="Optional note..."
                  value={notes}
                  onChangeText={setNotes}
                />
                <NeoPopButton
                  title={activeModal === 'edit_person' ? 'Save Changes' : 'Add Person'}
                  onPress={submitPerson}
                  loading={submitting}
                />
              </>
            ) : activeModal === 'lend' || activeModal === 'borrow' ? (
              people.length === 0 ? (
                <Text style={{ fontFamily: FONTS.sansRegular, color: colors.inkSecondary }}>
                  Add at least one person first under People.
                </Text>
              ) : (
                <>
                  <PickerChips
                    label="Person"
                    options={people.map((p) => ({ id: p.person.id, label: p.person.name }))}
                    value={selectedPersonId}
                    onChange={setSelectedPersonId}
                  />
                  <CredInput
                    label="Amount (₹)"
                    monoTag="INR"
                    requiredMark
                    keyboardType="decimal-pad"
                    placeholder="5000"
                    value={amount}
                    onChangeText={setAmount}
                  />
                  <PickerChips
                    label="Account"
                    options={accounts.map((a) => ({ id: a.id, label: a.name }))}
                    value={accountId}
                    onChange={setAccountId}
                  />
                  <CredInput
                    label="Date (YYYY-MM-DD)"
                    monoTag="IST"
                    value={date}
                    onChangeText={setDate}
                  />
                  <CredInput
                    label="Expected Repayment Date (Optional)"
                    placeholder="YYYY-MM-DD"
                    value={expectedDue}
                    onChangeText={setExpectedDue}
                  />
                  <CredInput
                    label="Notes"
                    placeholder={copy.placeholders.lendNotes}
                    value={notes}
                    onChangeText={setNotes}
                  />
                  <NeoPopButton
                    title={activeModal === 'lend' ? 'Record Lending' : 'Record Borrowing'}
                    onPress={() => submitObligation(activeModal === 'lend' ? 'lent' : 'borrowed')}
                    loading={submitting}
                  />
                </>
              )
            ) : activeModal === 'repayment' ? (
              obligations.length === 0 ? (
                <Text style={{ fontFamily: FONTS.sansRegular, color: colors.inkSecondary }}>
                  No open lending or borrowing balances to settle right now.
                </Text>
              ) : (
                <>
                  <PickerChips
                    label="Select Open Record"
                    options={obligations.map((o) => ({
                      id: o.id,
                      label: `${o.personName || 'Person'} · ${o.direction === 'lent' ? 'Owes you' : 'You owe'} ${formatPaise(o.remainingAmountPaise, { showDecimals: false })}`,
                    }))}
                    value={activeOb?.id || ''}
                    onChange={setSelectedObId}
                  />
                  {activeOb && (
                    <NeoPopButton
                      title={`Fill Full Remaining (${formatPaise(activeOb.remainingAmountPaise)})`}
                      variant="secondary"
                      size="sm"
                      onPress={() => setAmount(paiseToRupeeString(activeOb.remainingAmountPaise))}
                    />
                  )}
                  <CredInput
                    label="Repayment Amount (₹)"
                    monoTag="INR"
                    requiredMark
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    value={amount}
                    onChangeText={setAmount}
                  />
                  <PickerChips
                    label="Account"
                    options={accounts.map((a) => ({ id: a.id, label: a.name }))}
                    value={accountId}
                    onChange={setAccountId}
                  />
                  <CredInput
                    label="Date (YYYY-MM-DD)"
                    monoTag="IST"
                    value={date}
                    onChangeText={setDate}
                  />
                  <NeoPopButton
                    title="Record Repayment"
                    onPress={submitRepayment}
                    loading={submitting}
                  />
                </>
              )
            ) : activeModal === 'loan' ? (
              <>
                <CredInput
                  label="Lender"
                  requiredMark
                  placeholder="HDFC Bank"
                  value={loanLender}
                  onChangeText={setLoanLender}
                />
                <CredInput
                  label="Loan Name"
                  requiredMark
                  placeholder="Car Loan / MacBook EMI"
                  value={loanName}
                  onChangeText={setLoanName}
                />
                <CredInput
                  label="Principal Amount (₹)"
                  monoTag="INR"
                  requiredMark
                  keyboardType="decimal-pad"
                  placeholder="100000"
                  value={loanPrincipal}
                  onChangeText={setLoanPrincipal}
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <CredInput
                      label="Rate % (Opt)"
                      keyboardType="decimal-pad"
                      placeholder="10.5"
                      value={loanRate}
                      onChangeText={setLoanRate}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <CredInput
                      label="Tenure (Mo)"
                      keyboardType="number-pad"
                      placeholder="12"
                      value={loanTenure}
                      onChangeText={setLoanTenure}
                    />
                  </View>
                </View>
                <CredInput label="Start Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
                <CredInput
                  label="First EMI Date (YYYY-MM-DD)"
                  placeholder="2027-01-10"
                  value={loanFirstEmi}
                  onChangeText={setLoanFirstEmi}
                />
                <NeoPopButton title="Create Loan" onPress={submitLoan} loading={submitting} />
              </>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
