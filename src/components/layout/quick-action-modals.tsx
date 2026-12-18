'use client';

import * as React from 'react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Dialog, SheetDialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { BrandSpinner } from '@/components/ui/states';
import { FieldLabel, Input, Select, Textarea } from '@/components/ui/input';
import { KAASU_SPRING } from '@/lib/motion';
import { useQuickActions } from './quick-action-context';
import { apiFetch, createIdempotencyKey, readCachedGet } from '@/lib/api/client';
import { formatPaise, paiseToRupeeString } from '@/lib/money/paise';
import { toISODateIST } from '@/lib/utils/date';
import type { AccountDTO, CategoryDTO, ObligationDTO, PersonBalanceSummary } from '@/types/finance';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;

export function QuickActionModals() {
  const { activeAction, actionSelection, closeAction, triggerRefresh, openAction } =
    useQuickActions();
  const [accounts, setAccounts] = React.useState<AccountDTO[]>([]);
  const [categories, setCategories] = React.useState<CategoryDTO[]>([]);
  const [people, setPeople] = React.useState<PersonBalanceSummary[]>([]);
  const [obligations, setObligations] = React.useState<ObligationDTO[]>([]);
  const [selectedAccountId, setSelectedAccountId] = React.useState('');
  const [lookupError, setLookupError] = React.useState(false);
  const [loadingLookups, setLoadingLookups] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const today = toISODateIST(new Date());

  // Load only the lookup options actually required for the opened modal
  useIsomorphicLayoutEffect(() => {
    if (!activeAction) return;
    let mounted = true;
    const needsAccounts =
      activeAction === 'expense' ||
      activeAction === 'income' ||
      activeAction === 'transfer' ||
      activeAction === 'adjustment' ||
      activeAction === 'lend' ||
      activeAction === 'borrow' ||
      activeAction === 'repayment';
    const needsCategories =
      activeAction === 'expense' ||
      activeAction === 'income' ||
      activeAction === 'transfer' ||
      activeAction === 'adjustment';
    const needsPeople = activeAction === 'lend' || activeAction === 'borrow';
    const needsObligations = activeAction === 'repayment';

    setSelectedObId(actionSelection.obligationId || '');
    setRepayAmount('');
    setLookupError(false);

    if (!needsAccounts && !needsCategories && !needsPeople && !needsObligations) {
      setLoadingLookups(false);
      return;
    }

    // Hydrate immediately from session cache so controls don't flash empty while revalidating
    const cachedAccs = needsAccounts ? readCachedGet<AccountDTO[]>('/api/accounts') : undefined;
    const cachedCats = needsCategories
      ? readCachedGet<CategoryDTO[]>('/api/categories')
      : undefined;
    const cachedPeople = needsPeople
      ? readCachedGet<PersonBalanceSummary[]>('/api/people')
      : undefined;
    if (cachedAccs) {
      setAccounts(cachedAccs);
      setSelectedAccountId(
        actionSelection.accountId ||
          cachedAccs.find((a) => a.isDefault)?.id ||
          cachedAccs[0]?.id ||
          '',
      );
    } else if (needsAccounts) {
      setAccounts([]);
      setSelectedAccountId('');
    }
    if (cachedCats) setCategories(cachedCats);
    else if (needsCategories) setCategories([]);
    if (cachedPeople) setPeople(cachedPeople);
    else if (needsPeople) setPeople([]);
    if (needsObligations) setObligations([]);

    const hasWarmCore =
      (!needsAccounts || Boolean(cachedAccs)) &&
      (!needsCategories || Boolean(cachedCats)) &&
      (!needsPeople || Boolean(cachedPeople)) &&
      !needsObligations;
    setLoadingLookups(!hasWarmCore);

    const load = async () => {
      try {
        const tasks: Array<Promise<void>> = [];
        if (needsAccounts) {
          tasks.push(
            apiFetch<AccountDTO[]>('/api/accounts').then((accData) => {
              if (!mounted) return;
              setAccounts(accData);
              const defAcc =
                actionSelection.accountId ||
                accData.find((a) => a.isDefault)?.id ||
                accData[0]?.id ||
                '';
              setSelectedAccountId((previous) =>
                accData.some((account) => account.id === previous) ? previous : defAcc,
              );
            }),
          );
        }
        if (needsCategories) {
          tasks.push(
            apiFetch<CategoryDTO[]>('/api/categories').then((catData) => {
              if (mounted) setCategories(catData);
            }),
          );
        }
        if (needsPeople) {
          tasks.push(
            apiFetch<PersonBalanceSummary[]>('/api/people').then((pData) => {
              if (mounted) setPeople(pData);
            }),
          );
        }
        if (needsObligations) {
          tasks.push(
            Promise.all([
              apiFetch<ObligationDTO[]>('/api/lending'),
              apiFetch<ObligationDTO[]>('/api/borrowing'),
            ]).then(([lent, borrowed]) => {
              if (!mounted) return;
              setObligations(
                [...lent, ...borrowed].filter(
                  (o) =>
                    o.remainingAmountPaise > 0 &&
                    (!actionSelection.personId || o.personId === actionSelection.personId),
                ),
              );
            }),
          );
        }
        await Promise.all(tasks);
      } catch {
        if (mounted) {
          setLookupError(true);
          toast.error('Could not load form options. Close this form and try again.');
        }
      } finally {
        if (mounted) setLoadingLookups(false);
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, [activeAction, actionSelection]);

  const effectiveAccountId =
    selectedAccountId || accounts.find((a) => a.isDefault)?.id || accounts[0]?.id || '';

  // --- Transaction Submit ---
  const handleTransactionSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const type = String(form.get('type') || activeAction || 'expense');
    setSubmitting(true);
    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(),
        body: JSON.stringify({
          type,
          amountRupees: String(form.get('amountRupees') || ''),
          date: String(form.get('date') || today),
          accountId: String(form.get('accountId') || ''),
          toAccountId: type === 'transfer' ? String(form.get('toAccountId') || '') || null : null,
          categoryId:
            type === 'expense' || type === 'income'
              ? String(form.get('categoryId') || '') || null
              : null,
          description: String(form.get('description') || ''),
          notes: String(form.get('notes') || ''),
        }),
      });
      toast.success('Transaction recorded');
      triggerRefresh();
      closeAction();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save transaction');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Person Submit ---
  const handlePersonSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    try {
      await apiFetch('/api/people', {
        method: 'POST',
        body: JSON.stringify({
          name: String(form.get('name') || ''),
          phone: String(form.get('phone') || ''),
          email: String(form.get('email') || ''),
          description: String(form.get('description') || ''),
          notes: String(form.get('notes') || ''),
        }),
      });
      toast.success('Person added to ledger');
      triggerRefresh();
      closeAction();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add person');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Lend / Borrow Submit ---
  const handleObligationSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
    direction: 'lent' | 'borrowed',
  ) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    try {
      await apiFetch(direction === 'lent' ? '/api/lending' : '/api/borrowing', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(),
        body: JSON.stringify({
          personId: String(form.get('personId') || ''),
          accountId: String(form.get('accountId') || ''),
          amountRupees: String(form.get('amountRupees') || ''),
          date: String(form.get('date') || today),
          expectedRepaymentDate: String(form.get('expectedRepaymentDate') || '') || null,
          notes: String(form.get('notes') || ''),
        }),
      });
      toast.success(direction === 'lent' ? 'Lending record created' : 'Borrowing record created');
      triggerRefresh();
      closeAction();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save record');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Repayment Submit ---
  const [selectedObId, setSelectedObId] = React.useState('');
  const [repayAmount, setRepayAmount] = React.useState('');
  const selectedOb = obligations.find((o) => o.id === selectedObId) || obligations[0];

  React.useEffect(() => {
    if (activeAction === 'repayment' && obligations.length > 0 && !selectedObId) {
      setSelectedObId(obligations[0]!.id);
    }
    if (activeAction !== 'repayment') {
      setSelectedObId('');
      setRepayAmount('');
    }
  }, [activeAction, obligations, selectedObId]);

  const handleRepaymentSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    try {
      await apiFetch('/api/repayments', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(),
        body: JSON.stringify({
          obligationId: String(form.get('obligationId') || selectedOb?.id || ''),
          accountId: String(form.get('accountId') || ''),
          amountRupees: repayAmount || String(form.get('amountRupees') || ''),
          date: String(form.get('date') || today),
          notes: String(form.get('notes') || ''),
        }),
      });
      toast.success('Repayment recorded & balances updated');
      triggerRefresh();
      closeAction();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record repayment');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Loan Submit ---
  const handleLoanSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    try {
      await apiFetch('/api/loans', {
        method: 'POST',
        body: JSON.stringify({
          lender: String(form.get('lender') || ''),
          name: String(form.get('name') || ''),
          loanType: String(form.get('loanType') || 'personal'),
          principalRupees: String(form.get('principalRupees') || ''),
          interestRatePercent: String(form.get('interestRatePercent') || '') || null,
          interestType: String(form.get('interestType') || 'unknown'),
          startDate: String(form.get('startDate') || today),
          tenureMonths: String(form.get('tenureMonths') || '') || null,
          emiAmountRupees: String(form.get('emiAmountRupees') || '') || null,
          firstEmiDate: String(form.get('firstEmiDate') || '') || null,
          notes: String(form.get('notes') || ''),
        }),
      });
      toast.success('Loan created');
      triggerRefresh();
      closeAction();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create loan');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Account Submit ---
  const handleAccountSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    try {
      await apiFetch('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({
          name: String(form.get('name') || ''),
          type: String(form.get('type') || 'bank'),
          openingBalanceRupees: String(form.get('openingBalanceRupees') || '0'),
          institution: String(form.get('institution') || ''),
          last4: String(form.get('last4') || ''),
          isDefault: form.get('isDefault') === 'on',
        }),
      });
      toast.success('Account added');
      triggerRefresh();
      closeAction();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create account');
    } finally {
      setSubmitting(false);
    }
  };

  const isTxModal =
    activeAction === 'expense' ||
    activeAction === 'income' ||
    activeAction === 'transfer' ||
    activeAction === 'adjustment';

  const [txTab, setTxTab] = React.useState<'expense' | 'income' | 'transfer' | 'adjustment'>(
    'expense',
  );
  React.useEffect(() => {
    if (
      activeAction === 'expense' ||
      activeAction === 'income' ||
      activeAction === 'transfer' ||
      activeAction === 'adjustment'
    ) {
      setTxTab(activeAction);
    }
  }, [activeAction]);

  const filteredCategories = categories.filter(
    (c) => c.kind === (txTab === 'income' ? 'income' : 'expense'),
  );

  return (
    <Dialog
      open={activeAction !== null}
      onOpenChange={(open) => !open && !submitting && closeAction()}
    >
      {isTxModal && (
        <SheetDialogContent
          systemTag="Transaction"
          title="Record Transaction"
          subtitle={
            txTab === 'adjustment'
              ? 'Enter a signed change: positive adds money, negative removes it. A correction is excluded from income and expenses.'
              : 'Recorded accurately down to the paisa (INR).'
          }
        >
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-background-secondary/75 p-1 mb-5">
            {(['expense', 'income', 'transfer', 'adjustment'] as const).map((t) => {
              const active = txTab === t;
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTxTab(t)}
                  className={`relative rounded-lg py-2 text-xs font-medium capitalize transition-colors ${
                    active ? 'text-background' : 'text-foreground-secondary hover:text-foreground'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="qa-tx-tab"
                      transition={KAASU_SPRING.snappy}
                      className="absolute inset-0 rounded-lg bg-foreground"
                    />
                  )}
                  <span className="relative z-10">{t === 'adjustment' ? 'Adjust' : t}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleTransactionSubmit} className="space-y-4">
            <input type="hidden" name="type" value={txTab} />

            {/* Hero Amount Input */}
            <div className="rounded-xl border border-border bg-background-secondary/55 px-4 py-3.5 focus-within:border-primary/70 focus-within:bg-surface transition-colors">
              <label
                htmlFor="qa-amount"
                className="block font-mono text-[10px] uppercase tracking-[0.18em] text-foreground-muted mb-1"
              >
                Amount (INR) <span className="text-primary">*</span>
              </label>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-primary select-none">₹</span>
                <input
                  id="qa-amount"
                  name="amountRupees"
                  inputMode="decimal"
                  placeholder="0.00"
                  required
                  autoFocus
                  className="min-w-0 w-full bg-transparent text-3xl font-bold tracking-[0.2px] tabular-nums text-foreground placeholder:text-foreground-muted/50 focus:outline-none"
                />
                {txTab === 'adjustment' && (
                  <button
                    type="button"
                    className="shrink-0 rounded-xl bg-surface px-3 py-2 text-sm font-semibold text-primary"
                    aria-label="Switch amount sign"
                    onClick={(event) => {
                      const input = event.currentTarget.form?.elements.namedItem('amountRupees');
                      if (input instanceof HTMLInputElement) {
                        input.value = input.value.startsWith('-')
                          ? input.value.slice(1)
                          : '-' + input.value.replace(/^\+/, '');
                        input.focus();
                      }
                    }}
                  >
                    ＋ / −
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <FieldLabel htmlFor="qa-desc" requiredMark>
                  Description
                </FieldLabel>
                <Input
                  id="qa-desc"
                  name="description"
                  placeholder={
                    txTab === 'expense'
                      ? 'Coffee, metro, rent...'
                      : txTab === 'income'
                        ? 'Salary, invoice...'
                        : txTab === 'adjustment'
                          ? 'Balance correction'
                          : 'Transfer to savings...'
                  }
                  required
                />
              </div>
              <div>
                <FieldLabel htmlFor="qa-date" requiredMark monoTag="IST">
                  Date
                </FieldLabel>
                <Input id="qa-date" name="date" type="date" defaultValue={today} required />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="qa-account" requiredMark>
                  {txTab === 'transfer' ? 'From Account' : 'Account'}
                </FieldLabel>
                <Select
                  id="qa-account"
                  name="accountId"
                  value={effectiveAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  disabled={loadingLookups}
                  required
                >
                  {accounts.length === 0 ? (
                    <option value="">
                      {loadingLookups ? 'Loading accounts...' : 'No active accounts'}
                    </option>
                  ) : (
                    accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({formatPaise(a.currentBalancePaise)})
                      </option>
                    ))
                  )}
                </Select>
              </div>

              {txTab === 'transfer' ? (
                <div>
                  <FieldLabel htmlFor="qa-to-account" requiredMark>
                    To Account
                  </FieldLabel>
                  <Select id="qa-to-account" name="toAccountId" required>
                    <option value="">Select destination</option>
                    {accounts
                      .filter((a) => a.id !== effectiveAccountId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </Select>
                </div>
              ) : (
                <div hidden={txTab === 'adjustment'}>
                  <FieldLabel htmlFor="qa-category">Category</FieldLabel>
                  <Select id="qa-category" name="categoryId">
                    <option value="">Uncategorized</option>
                    {filteredCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>

            <div>
              <FieldLabel htmlFor="qa-notes">Notes</FieldLabel>
              <Textarea id="qa-notes" name="notes" placeholder="Optional reference or context..." />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={closeAction}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting} disabled={loadingLookups || lookupError}>
                Save {txTab}
              </Button>
            </div>
          </form>
        </SheetDialogContent>
      )}

      {activeAction === 'person' && (
        <SheetDialogContent
          systemTag="Contact"
          title="Add Person"
          subtitle="Track independent lending & borrowing balances with this person."
        >
          <form onSubmit={handlePersonSubmit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="p-name" requiredMark>
                Full Name
              </FieldLabel>
              <Input id="p-name" name="name" placeholder="Arjun Krishnan" required />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="p-phone">Phone (optional)</FieldLabel>
                <Input id="p-phone" name="phone" placeholder="+91 98765 43210" />
              </div>
              <div>
                <FieldLabel htmlFor="p-email">Email (optional)</FieldLabel>
                <Input id="p-email" name="email" type="email" placeholder="arjun@example.com" />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="p-desc">Relationship / Context</FieldLabel>
              <Input id="p-desc" name="description" placeholder="Colleague, roommate, family..." />
            </div>
            <div>
              <FieldLabel htmlFor="p-notes">Notes</FieldLabel>
              <Textarea id="p-notes" name="notes" placeholder="Optional notes..." />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={closeAction}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting} disabled={loadingLookups || lookupError}>
                Add Person
              </Button>
            </div>
          </form>
        </SheetDialogContent>
      )}

      {(activeAction === 'lend' || activeAction === 'borrow') && (
        <SheetDialogContent
          systemTag={activeAction === 'lend' ? 'Receivable' : 'Payable'}
          title={activeAction === 'lend' ? 'Lend Money' : 'Borrow Money'}
          subtitle={
            activeAction === 'lend'
              ? 'Reduces cash and increases receivables. Does not inflate expenses.'
              : 'Increases cash and payables. Does not count as income.'
          }
        >
          {loadingLookups ? (
            <div
              role="status"
              className="flex items-center justify-center gap-2.5 py-7 text-sm font-medium text-foreground-secondary"
            >
              <BrandSpinner size="sm" />
              <span>Loading people and accounts…</span>
            </div>
          ) : people.length === 0 ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm text-foreground-secondary">
                Add at least one person before recording lending or borrowing.
              </p>
              <Button type="button" onClick={() => openAction('person')}>
                Add Person First
              </Button>
            </div>
          ) : (
            <form
              onSubmit={(e) =>
                handleObligationSubmit(e, activeAction === 'lend' ? 'lent' : 'borrowed')
              }
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="ob-person" requiredMark>
                    Person
                  </FieldLabel>
                  <Select
                    id="ob-person"
                    name="personId"
                    defaultValue={actionSelection.personId}
                    required
                  >
                    {people.map((p) => (
                      <option key={p.person.id} value={p.person.id}>
                        {p.person.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <FieldLabel htmlFor="ob-account" requiredMark>
                    Account
                  </FieldLabel>
                  <Select
                    id="ob-account"
                    name="accountId"
                    value={effectiveAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    disabled={loadingLookups}
                    required
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({formatPaise(a.currentBalancePaise)})
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="ob-amount" requiredMark monoTag="INR">
                    Amount (₹)
                  </FieldLabel>
                  <Input
                    id="ob-amount"
                    name="amountRupees"
                    inputMode="decimal"
                    placeholder="10000"
                    required
                    className="font-mono text-base tabular-nums"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-date" requiredMark>
                    Date
                  </FieldLabel>
                  <Input id="ob-date" name="date" type="date" defaultValue={today} required />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="ob-due">Expected Repayment Date (optional)</FieldLabel>
                <Input id="ob-due" name="expectedRepaymentDate" type="date" />
              </div>

              <div>
                <FieldLabel htmlFor="ob-notes">Notes</FieldLabel>
                <Textarea id="ob-notes" name="notes" placeholder="Purpose or terms..." />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={closeAction}>
                  Cancel
                </Button>
                <Button type="submit" loading={submitting} disabled={loadingLookups || lookupError}>
                  {activeAction === 'lend' ? 'Record Lending' : 'Record Borrowing'}
                </Button>
              </div>
            </form>
          )}
        </SheetDialogContent>
      )}

      {activeAction === 'repayment' && (
        <SheetDialogContent
          systemTag="Settlement"
          title="Record Repayment"
          subtitle="Linked directly to the selected balance and prevents overpayment."
        >
          {loadingLookups ? (
            <div
              role="status"
              className="flex items-center justify-center gap-2.5 py-7 text-sm font-medium text-foreground-secondary"
            >
              <BrandSpinner size="sm" />
              <span>Loading balances…</span>
            </div>
          ) : obligations.length === 0 ? (
            <div className="py-6 text-center text-sm text-foreground-secondary">
              No active lending or borrowing balances to settle right now.
            </div>
          ) : (
            <form onSubmit={handleRepaymentSubmit} className="space-y-4">
              <div>
                <FieldLabel htmlFor="rep-ob" requiredMark>
                  Select Record to Settle
                </FieldLabel>
                <Select
                  id="rep-ob"
                  name="obligationId"
                  value={selectedOb?.id || ''}
                  onChange={(e) => setSelectedObId(e.target.value)}
                  required
                >
                  {obligations.map((o) => (
                    <option key={o.id} value={o.id}>
                      [{o.direction === 'lent' ? 'Receivable' : 'Payable'}] {o.personName} —
                      Remaining {formatPaise(o.remainingAmountPaise)}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="rep-amount" requiredMark monoTag="INR">
                    Repayment Amount (₹)
                  </FieldLabel>
                  <div className="flex gap-1.5">
                    <Input
                      id="rep-amount"
                      name="amountRupees"
                      inputMode="decimal"
                      value={repayAmount}
                      onChange={(e) => setRepayAmount(e.target.value)}
                      placeholder="3000"
                      required
                      className="font-mono tabular-nums"
                    />
                    {selectedOb && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setRepayAmount(paiseToRupeeString(selectedOb.remainingAmountPaise))
                        }
                      >
                        Full
                      </Button>
                    )}
                  </div>
                </div>
                <div>
                  <FieldLabel htmlFor="rep-date" requiredMark>
                    Repayment Date
                  </FieldLabel>
                  <Input id="rep-date" name="date" type="date" defaultValue={today} required />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="rep-acc" requiredMark>
                  Payment Account
                </FieldLabel>
                <Select
                  id="rep-acc"
                  name="accountId"
                  value={effectiveAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  disabled={loadingLookups}
                  required
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatPaise(a.currentBalancePaise)})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <FieldLabel htmlFor="rep-notes">Notes</FieldLabel>
                <Textarea
                  id="rep-notes"
                  name="notes"
                  placeholder="UPI ref, bank transfer note..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={closeAction}>
                  Cancel
                </Button>
                <Button type="submit" loading={submitting} disabled={loadingLookups || lookupError}>
                  Record Repayment
                </Button>
              </div>
            </form>
          )}
        </SheetDialogContent>
      )}

      {activeAction === 'loan' && (
        <SheetDialogContent
          systemTag="New Loan"
          title="Add Loan & EMI Schedule"
          subtitle="Enter your loan terms to generate an accurate EMI schedule."
        >
          <form onSubmit={handleLoanSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="ln-lender" requiredMark>
                  Bank / Lender
                </FieldLabel>
                <Input id="ln-lender" name="lender" placeholder="HDFC Bank" required />
              </div>
              <div>
                <FieldLabel htmlFor="ln-name" requiredMark>
                  Loan Name
                </FieldLabel>
                <Input id="ln-name" name="name" placeholder="Home Loan / Car Loan" required />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="ln-type" requiredMark>
                  Loan Type
                </FieldLabel>
                <Select id="ln-type" name="loanType" defaultValue="personal">
                  <option value="personal">Personal Loan</option>
                  <option value="home">Home Loan</option>
                  <option value="vehicle">Vehicle Loan</option>
                  <option value="education">Education Loan</option>
                  <option value="credit_card_emi">Credit Card EMI</option>
                  <option value="other">Other Loan</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="ln-principal" requiredMark monoTag="INR">
                  Principal Amount (₹)
                </FieldLabel>
                <Input
                  id="ln-principal"
                  name="principalRupees"
                  inputMode="decimal"
                  placeholder="500000"
                  required
                  className="font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <FieldLabel htmlFor="ln-int-type">Interest Type</FieldLabel>
                <Select id="ln-int-type" name="interestType" defaultValue="reducing">
                  <option value="reducing">Reducing Balance</option>
                  <option value="flat">Flat Rate</option>
                  <option value="unknown">Unknown</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="ln-rate">Rate (% p.a.)</FieldLabel>
                <Input
                  id="ln-rate"
                  name="interestRatePercent"
                  inputMode="decimal"
                  placeholder="10.5"
                />
              </div>
              <div>
                <FieldLabel htmlFor="ln-tenure">Tenure (Months)</FieldLabel>
                <Input
                  id="ln-tenure"
                  name="tenureMonths"
                  type="number"
                  min={1}
                  max={600}
                  placeholder="24"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <FieldLabel htmlFor="ln-start" requiredMark>
                  Start Date
                </FieldLabel>
                <Input id="ln-start" name="startDate" type="date" defaultValue={today} required />
              </div>
              <div>
                <FieldLabel htmlFor="ln-first-emi">First EMI Date</FieldLabel>
                <Input id="ln-first-emi" name="firstEmiDate" type="date" />
              </div>
              <div>
                <FieldLabel htmlFor="ln-emi">EMI Override (₹)</FieldLabel>
                <Input
                  id="ln-emi"
                  name="emiAmountRupees"
                  inputMode="decimal"
                  placeholder="Auto-calculated"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="ln-notes">Notes</FieldLabel>
              <Textarea id="ln-notes" name="notes" placeholder="Loan account number, terms..." />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={closeAction}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting} disabled={loadingLookups || lookupError}>
                Create Loan
              </Button>
            </div>
          </form>
        </SheetDialogContent>
      )}

      {activeAction === 'account' && (
        <SheetDialogContent
          systemTag="New Account"
          title="Add Financial Account"
          subtitle="Track bank accounts, UPI wallets, cash, or credit cards separately."
        >
          <form onSubmit={handleAccountSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="ac-name" requiredMark>
                  Account Name
                </FieldLabel>
                <Input id="ac-name" name="name" placeholder="HDFC Savings" required />
              </div>
              <div>
                <FieldLabel htmlFor="ac-type" requiredMark>
                  Account Type
                </FieldLabel>
                <Select id="ac-type" name="type" defaultValue="bank">
                  <option value="bank">Bank Account</option>
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="wallet">Digital Wallet</option>
                  <option value="credit_card">Credit Card</option>
                  <option value="investment">Investment</option>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <FieldLabel htmlFor="ac-bal" requiredMark monoTag="INR">
                  Opening Balance (₹)
                </FieldLabel>
                <Input
                  id="ac-bal"
                  name="openingBalanceRupees"
                  inputMode="decimal"
                  defaultValue="0"
                  required
                  className="font-mono tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="ac-inst">Institution</FieldLabel>
                <Input id="ac-inst" name="institution" placeholder="HDFC / SBI / GPay" />
              </div>
              <div>
                <FieldLabel htmlFor="ac-last4">Last 4 Digits</FieldLabel>
                <Input id="ac-last4" name="last4" maxLength={4} placeholder="4821" />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground-secondary cursor-pointer">
              <input type="checkbox" name="isDefault" className="rounded border-border" />
              Set as default account for new entries
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={closeAction}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting} disabled={loadingLookups || lookupError}>
                Create Account
              </Button>
            </div>
          </form>
        </SheetDialogContent>
      )}
    </Dialog>
  );
}
