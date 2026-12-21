'use client';

import { PageIntro } from '@/components/ui/page-intro';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import * as React from 'react';
import Link from 'next/link';
import { Bell, HandCoins, Plus, Receipt } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FieldLabel, Input, Select, Textarea } from '@/components/ui/input';
import { Dialog, SheetDialogContent } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { PaymentReminderDialog } from '@/components/people/payment-reminder-dialog';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';
import { apiFetch, createIdempotencyKey, readCachedGet } from '@/lib/api/client';
import { formatPaise, paiseToRupeeString } from '@/lib/money/paise';
import { formatDateIN, toISODateIST } from '@/lib/utils/date';
import type { PaymentReminderTarget } from '@/lib/reminders/payment-reminder';
import type { AccountDTO, ObligationDirection, ObligationDTO } from '@/types/finance';

export function ObligationsLedgerView({ direction }: { direction: ObligationDirection }) {
  const { openAction, refreshCounter, triggerRefresh } = useQuickActions();
  const { copy } = useKaasuVibe();
  const endpoint = direction === 'lent' ? '/api/lending' : '/api/borrowing';
  const initialItems = readCachedGet<ObligationDTO[]>(endpoint);
  const [items, setItems] = React.useState<ObligationDTO[]>(initialItems ?? []);
  const [hasLoaded, setHasLoaded] = React.useState(Boolean(initialItems));
  const [accounts, setAccounts] = React.useState<AccountDTO[]>(
    () => readCachedGet<AccountDTO[]>('/api/accounts') ?? [],
  );
  const [statusFilter, setStatusFilter] = React.useState<string>('');
  const [loadedStatus, setLoadedStatus] = React.useState<string>('');
  const [loading, setLoading] = React.useState(!initialItems);
  const [error, setError] = React.useState<string | null>(null);

  const [repayTarget, setRepayTarget] = React.useState<ObligationDTO | null>(null);
  const [repayAmount, setRepayAmount] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [remindTarget, setRemindTarget] = React.useState<PaymentReminderTarget | null>(null);

  const loadAccounts = React.useCallback(async () => {
    try {
      const accs = await apiFetch<AccountDTO[]>('/api/accounts');
      setAccounts(accs);
    } catch {
      // Non-blocking lookup
    }
  }, []);

  React.useEffect(() => {
    void loadAccounts();
  }, [loadAccounts, refreshCounter]);

  const beginloadData = useRequestGate();
  const loadData = React.useCallback(async () => {
    const isCurrent = beginloadData();
    setLoading(true);
    setError(null);
    try {
      const q = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const obs = await apiFetch<ObligationDTO[]>(`${endpoint}${q}`);
      if (!isCurrent()) return;
      setItems(obs);
      setLoadedStatus(statusFilter);
      setHasLoaded(true);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : 'Failed to load records');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginloadData, endpoint, statusFilter]);

  React.useEffect(() => {
    void loadData();
  }, [loadData, refreshCounter]);

  const handleRecordRepayment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!repayTarget) return;
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    try {
      await apiFetch('/api/repayments', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(),
        body: JSON.stringify({
          obligationId: repayTarget.id,
          accountId: String(form.get('accountId') || ''),
          amountRupees: repayAmount,
          date: String(form.get('date') || toISODateIST(new Date())),
          notes: String(form.get('notes') || ''),
        }),
      });
      toast.success(
        direction === 'lent' ? copy.toasts.repaymentReceived : copy.toasts.repaymentPaid,
      );
      setRepayTarget(null);
      setRepayAmount('');
      triggerRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record repayment');
    } finally {
      setSubmitting(false);
    }
  };

  const totalOriginal = items.reduce((acc, i) => acc + i.originalAmountPaise, 0);
  const totalRepaid = items.reduce((acc, i) => acc + i.repaidAmountPaise, 0);
  const totalRemaining = items.reduce((acc, i) => acc + i.remainingAmountPaise, 0);

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageIntro className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="page-heading">
            {direction === 'lent' ? 'Lending & Receivables' : 'Borrowing & Payables'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
            <Link
              href="/lending"
              aria-current={direction === 'lent' ? 'page' : undefined}
              className={`inline-flex items-center h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                direction === 'lent'
                  ? 'bg-foreground text-background'
                  : 'text-foreground-secondary hover:text-foreground'
              }`}
            >
              Lending
            </Link>
            <Link
              href="/borrowing"
              aria-current={direction === 'borrowed' ? 'page' : undefined}
              className={`inline-flex items-center h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                direction === 'borrowed'
                  ? 'bg-foreground text-background'
                  : 'text-foreground-secondary hover:text-foreground'
              }`}
            >
              Borrowing
            </Link>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => openAction(direction === 'lent' ? 'lend' : 'borrow')}
          >
            <Plus className="h-3.5 w-3.5" />
            {direction === 'lent' ? 'Lend Money' : 'Borrow Money'}
          </Button>
        </div>
      </PageIntro>

      <section
        className="financial-summary"
        aria-label={direction === 'lent' ? 'Lending totals' : 'Borrowing totals'}
      >
        <div className="summary-primary">
          <p className="text-sm text-foreground-secondary">
            {direction === 'lent' ? 'Outstanding Receivables' : 'Outstanding Payables'}
          </p>
          {loadedStatus && (
            <p className="mt-1 text-xs capitalize text-foreground-muted">
              Filtered: {loadedStatus.replace(/_/g, ' ')}
            </p>
          )}
          <MoneyDisplay
            paise={totalRemaining}
            tone={totalRemaining > 0 ? (direction === 'lent' ? 'info' : 'expense') : 'muted'}
            className="mt-2 block text-[2rem] font-semibold tracking-[-0.035em]"
          />
        </div>
        <div className="summary-secondary">
          <div className="min-w-0">
            <p className="text-xs text-foreground-secondary">
              {direction === 'lent' ? 'Total Lent' : 'Total Borrowed'}
            </p>
            <MoneyDisplay paise={totalOriginal} className="mt-1 block text-xl font-semibold" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-foreground-secondary">Total Repaid</p>
            <MoneyDisplay
              paise={totalRepaid}
              tone={totalRepaid > 0 ? 'income' : 'muted'}
              className="mt-1 block text-xl font-semibold"
            />
          </div>
        </div>
      </section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Records</h2>
        <div className="w-[178px] sm:hidden">
          <Select
            aria-label="Filter lending and borrowing records"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="partially_repaid">Partially repaid</option>
            <option value="overdue">Overdue</option>
            <option value="settled">Settled</option>
          </Select>
        </div>
        <div
          className="hidden sm:flex items-center gap-1.5"
          role="group"
          aria-label="Filter records by status"
        >
          {['', 'active', 'partially_repaid', 'overdue', 'settled'].map((st) => (
            <button
              key={st || 'all'}
              type="button"
              aria-pressed={statusFilter === st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-medium capitalize transition-colors ${statusFilter === st ? 'bg-primary/10 text-primary' : 'text-foreground-secondary hover:bg-surface-elevated hover:text-foreground'}`}
            >
              {st ? st.replace(/_/g, ' ') : 'All'}
            </button>
          ))}
        </div>
      </div>
      {statusFilter !== loadedStatus && loading && (
        <p role="status" className="text-xs text-foreground-secondary">
          Updating records…
        </p>
      )}

      {loading && !hasLoaded ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<HandCoins className="h-5 w-5" />}
          code={direction === 'lent' ? 'No Receivables' : 'No Payables'}
          title={
            loadedStatus
              ? `No ${direction === 'lent' ? 'lending' : 'borrowing'} records match this status`
              : direction === 'lent'
                ? copy.people.emptyLendingTitle
                : copy.people.emptyBorrowingTitle
          }
          description={
            direction === 'lent' ? copy.people.emptyLendingDesc : copy.people.emptyBorrowingDesc
          }
          action={
            <Button size="sm" onClick={() => openAction(direction === 'lent' ? 'lend' : 'borrow')}>
              {direction === 'lent' ? 'Record Lending' : 'Record Borrowing'}
            </Button>
          }
        />
      ) : (
        <div className="record-list">
          {items.map((item) => {
            const pct = Math.min(
              100,
              Math.round((item.repaidAmountPaise / item.originalAmountPaise) * 100),
            );
            return (
              <article key={item.id} className="obligation-record record-row">
                <div className="record-identity flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/people/${item.personId}`}
                      className="text-base font-semibold hover:text-primary transition-colors"
                    >
                      {item.personName || 'Person'}
                    </Link>
                    <p className="text-xs text-foreground-secondary mt-1">
                      {formatDateIN(item.date)} · {item.accountName}
                      {item.expectedRepaymentDate
                        ? ` · Due ${formatDateIN(item.expectedRepaymentDate)}`
                        : ''}
                    </p>
                  </div>
                  <Badge
                    variant={
                      item.status === 'settled'
                        ? 'success'
                        : item.status === 'overdue'
                          ? 'danger'
                          : item.status === 'partially_repaid'
                            ? 'info'
                            : 'warning'
                    }
                  >
                    {item.status.replace(/_/g, ' ')}
                  </Badge>
                </div>

                <div className="record-metrics ledger-totals grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <span className="text-xs text-foreground-secondary block">Original</span>
                    <MoneyDisplay
                      paise={item.originalAmountPaise}
                      className="font-semibold mt-0.5 block"
                    />
                  </div>
                  <div>
                    <span className="text-xs text-foreground-secondary block">Repaid</span>
                    <MoneyDisplay
                      paise={item.repaidAmountPaise}
                      tone="income"
                      className="font-semibold mt-0.5 block"
                    />
                  </div>
                  <div>
                    <span className="text-xs text-foreground-secondary block">Remaining</span>
                    <MoneyDisplay
                      paise={item.remainingAmountPaise}
                      tone={
                        item.remainingAmountPaise > 0
                          ? direction === 'lent'
                            ? 'info'
                            : 'expense'
                          : 'muted'
                      }
                      className="font-semibold mt-0.5 block"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-background-secondary">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-foreground-secondary">
                    <span>{pct}% Settled</span>
                    {item.notes && <span className="truncate max-w-[200px]">{item.notes}</span>}
                  </div>
                </div>

                {item.remainingAmountPaise > 0 && (
                  <div className="pt-1 flex flex-wrap justify-end gap-2">
                    {direction === 'lent' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setRemindTarget({
                            personId: item.personId,
                            personName: item.personName || 'Person',
                            phone: item.personPhone,
                            email: item.personEmail,
                            totalRemainingPaise: item.remainingAmountPaise,
                            obligations: [item],
                          })
                        }
                      >
                        <Bell className="h-3.5 w-3.5" />
                        Remind
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setRepayTarget(item);
                        setRepayAmount(paiseToRupeeString(item.remainingAmountPaise));
                      }}
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      Record Repayment
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={repayTarget !== null} onOpenChange={(o) => !o && setRepayTarget(null)}>
        {repayTarget && (
          <SheetDialogContent
            systemTag="Settlement"
            title={`Repayment — ${repayTarget.personName}`}
            subtitle={`Remaining balance: ${formatPaise(repayTarget.remainingAmountPaise)}`}
          >
            <form onSubmit={handleRecordRepayment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <FieldLabel htmlFor="dir-rep-amt" requiredMark monoTag="INR">
                    Amount (₹)
                  </FieldLabel>
                  <Input
                    id="dir-rep-amt"
                    inputMode="decimal"
                    value={repayAmount}
                    onChange={(e) => setRepayAmount(e.target.value)}
                    required
                    className="font-mono tabular-nums"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="dir-rep-date" requiredMark>
                    Date
                  </FieldLabel>
                  <Input
                    id="dir-rep-date"
                    name="date"
                    type="date"
                    defaultValue={toISODateIST(new Date())}
                    required
                  />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="dir-rep-acc" requiredMark>
                  Account
                </FieldLabel>
                <Select
                  id="dir-rep-acc"
                  name="accountId"
                  defaultValue={accounts.find((a) => a.isDefault)?.id || accounts[0]?.id}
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
                <FieldLabel htmlFor="dir-rep-notes">Notes</FieldLabel>
                <Textarea id="dir-rep-notes" name="notes" placeholder="Optional reference..." />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setRepayTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={submitting}>
                  Confirm Repayment
                </Button>
              </div>
            </form>
          </SheetDialogContent>
        )}
      </Dialog>

      <PaymentReminderDialog target={remindTarget} onClose={() => setRemindTarget(null)} />
    </div>
  );
}
