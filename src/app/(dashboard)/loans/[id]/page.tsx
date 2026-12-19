'use client';

import { PageIntro } from '@/components/ui/page-intro';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Pencil, ArrowLeft, CheckCircle2, Info, Landmark, Receipt } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FieldLabel, Input, Select, Textarea } from '@/components/ui/input';
import { Dialog, SheetDialogContent } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState, ErrorState, ListSkeleton, StatCardSkeleton } from '@/components/ui/states';
import { TransactionRow } from '@/components/ui/transaction-row';
import { BlurFade } from '@/components/animata/wave-reveal';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';
import { apiFetch, createIdempotencyKey, readCachedGet } from '@/lib/api/client';
import { formatPaise, paiseToRupeeString } from '@/lib/money/paise';
import { formatDateIN, toISODateIST } from '@/lib/utils/date';
import type { LoanDetailDTO } from '@/services/loan.service';
import type { AccountDTO, LoanInstallmentDTO } from '@/types/finance';

export default function LoanDetailPage() {
  const params = useParams<{ id: string }>();
  const { refreshCounter, triggerRefresh } = useQuickActions();
  const { copy } = useKaasuVibe();
  const cachedLoan = params?.id
    ? (readCachedGet<LoanDetailDTO>(`/api/loans/${params.id}`) ?? null)
    : null;
  const [detail, setDetail] = React.useState<LoanDetailDTO | null>(cachedLoan);
  const [accounts, setAccounts] = React.useState<AccountDTO[]>(
    () => readCachedGet<AccountDTO[]>('/api/accounts') ?? [],
  );
  const [loading, setLoading] = React.useState(!cachedLoan);
  const [error, setError] = React.useState<string | null>(null);

  const [editingLoan, setEditingLoan] = React.useState(false);
  const [savingLoan, setSavingLoan] = React.useState(false);
  const [payModalOpen, setPayModalOpen] = React.useState(false);
  const [selectedInstallment, setSelectedInstallment] = React.useState<LoanInstallmentDTO | null>(
    null,
  );
  const [isPrepayment, setIsPrepayment] = React.useState(false);
  const [payAmount, setPayAmount] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const beginloadDetail = useRequestGate();
  const loadDetail = React.useCallback(async () => {
    const isCurrent = beginloadDetail();
    if (!params?.id) return;
    setLoading(true);
    setError(null);
    try {
      const [loanData, accData] = await Promise.all([
        apiFetch<LoanDetailDTO>(`/api/loans/${params.id}`),
        apiFetch<AccountDTO[]>('/api/accounts'),
      ]);
      if (!isCurrent()) return;
      setDetail(loanData);
      setAccounts(accData);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : 'Failed to load loan details');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginloadDetail, params?.id]);

  React.useEffect(() => {
    loadDetail();
  }, [loadDetail, refreshCounter]);

  const openInstallmentPayment = (inst: LoanInstallmentDTO) => {
    setSelectedInstallment(inst);
    setIsPrepayment(false);
    setPayAmount(paiseToRupeeString(inst.remainingAmountPaise));
    setPayModalOpen(true);
  };

  const openPrepayment = () => {
    setSelectedInstallment(null);
    setIsPrepayment(true);
    setPayAmount('');
    setPayModalOpen(true);
  };

  const handleSubmitPayment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!detail) return;
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    try {
      await apiFetch(`/api/loans/${detail.loan.id}/installments`, {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(),
        body: JSON.stringify({
          installmentId: selectedInstallment?.id ?? null,
          accountId: String(form.get('accountId') || ''),
          amountRupees: payAmount,
          date: String(form.get('date') || toISODateIST(new Date())),
          principalComponentRupees: String(form.get('principalComponentRupees') || '') || null,
          interestComponentRupees: String(form.get('interestComponentRupees') || '') || null,
          isPrepayment,
          notes: String(form.get('notes') || ''),
        }),
      });
      toast.success(isPrepayment ? copy.toasts.prepaymentPaid : copy.toasts.emiPaid);
      setPayModalOpen(false);
      triggerRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  const saveLoan = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail || savingLoan) return;
    const data = new FormData(event.currentTarget);
    setSavingLoan(true);
    try {
      await apiFetch(`/api/loans/${detail.loan.id}`, {
        method: 'PATCH',
        body: JSON.stringify(Object.fromEntries(data)),
      });
      toast.success('Loan details updated');
      setEditingLoan(false);
      triggerRefresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update loan');
    } finally {
      setSavingLoan(false);
    }
  };
  if (loading && !detail) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <ListSkeleton rows={6} />
      </div>
    );
  }

  if (error || !detail) {
    return <ErrorState message={error || 'Loan not found'} onRetry={loadDetail} />;
  }

  const { loan, installments, payments } = detail;
  const paidInstallmentsCount = installments.filter((i) => i.status === 'paid').length;
  const scheduleProgressPct =
    installments.length > 0 ? Math.round((paidInstallmentsCount / installments.length) * 100) : 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageIntro className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Link
            href="/loans"
            className="inline-flex items-center gap-1.5 text-xs text-foreground-secondary hover:text-primary transition-colors mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Loans
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="page-heading">{loan.name}</h1>
            <Badge variant={loan.status === 'closed' ? 'success' : 'default'}>{loan.status}</Badge>
          </div>
          <p className="text-xs text-foreground-secondary mt-1">
            {loan.lender} · {loan.loanType.replace(/_/g, ' ')} · Started{' '}
            {formatDateIN(loan.startDate)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditingLoan(true)}>
            <Pencil className="h-4 w-4" />
            Edit details
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={openPrepayment}
            disabled={loan.status === 'closed'}
          >
            <Receipt className="h-3.5 w-3.5" />
            Record Prepayment
          </Button>
        </div>
      </PageIntro>

      {loan.status === 'closed' && (
        <p className="rounded-xl border border-success/25 bg-success/5 p-4 text-sm text-foreground-secondary">
          This loan is closed in your ledger. Any unpaid entries in the original schedule are
          cancelled, never marked as paid. Confirm final settlement with your lender.
        </p>
      )}
      <Dialog open={editingLoan} onOpenChange={setEditingLoan}>
        <SheetDialogContent
          title="Edit loan details"
          subtitle="Your recorded schedule and payments stay in your history."
        >
          <form onSubmit={saveLoan} className="space-y-4">
            <div>
              <FieldLabel htmlFor="edit-loan-name">Loan name</FieldLabel>
              <Input
                id="edit-loan-name"
                name="name"
                defaultValue={loan.name}
                maxLength={120}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="edit-loan-lender">Lender</FieldLabel>
              <Input
                id="edit-loan-lender"
                name="lender"
                defaultValue={loan.lender}
                maxLength={120}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="edit-loan-notes">Notes</FieldLabel>
              <Textarea
                id="edit-loan-notes"
                name="notes"
                defaultValue={loan.notes}
                maxLength={1000}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setEditingLoan(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingLoan}>
                Save loan
              </Button>
            </div>
          </form>
        </SheetDialogContent>
      </Dialog>
      {/* Loan summary */}
      <BlurFade delay={0.04}>
        <section className="detail-summary rounded-xl border border-border bg-surface p-5 sm:p-6 text-foreground space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-foreground-secondary">Outstanding principal</p>
              {loan.outstandingPrincipalPaise !== null &&
              loan.outstandingPrincipalPaise !== undefined ? (
                <MoneyDisplay
                  paise={loan.outstandingPrincipalPaise}
                  className="mt-1.5 block text-3xl sm:text-4xl font-semibold tracking-[-0.035em]"
                />
              ) : (
                <p className="mt-2 text-2xl font-semibold text-foreground-secondary">Unknown</p>
              )}
            </div>

            {installments.length > 0 && (
              <div className="sm:text-right">
                <p className="text-xs font-medium text-foreground-secondary">
                  Installments Completed
                </p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                  {paidInstallmentsCount} / {installments.length}{' '}
                  <span className="text-xs tabular-nums text-primary">
                    ({scheduleProgressPct}%)
                  </span>
                </p>
              </div>
            )}
          </div>

          {installments.length > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-background-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all duration-700"
                style={{ width: `${scheduleProgressPct}%` }}
              />
            </div>
          )}

          <div className="ledger-totals grid grid-cols-3 gap-4 border-t border-divider pt-5">
            <div>
              <p className="text-xs font-medium text-foreground-secondary">Monthly EMI</p>
              {loan.emiAmountPaise ? (
                <MoneyDisplay
                  paise={loan.emiAmountPaise}
                  tone="warning"
                  className="mt-1 block text-base sm:text-lg font-semibold"
                />
              ) : (
                <p className="mt-1 text-sm text-foreground-muted">Not set</p>
              )}
            </div>
            <div>
              <p className="text-xs font-medium text-foreground-secondary">Total Paid</p>
              <MoneyDisplay
                paise={loan.totalPaidPaise}
                tone="income"
                className="mt-1 block text-base sm:text-lg font-semibold"
              />
            </div>
            <div>
              <p className="text-xs font-medium text-foreground-secondary">Loan principal</p>
              <MoneyDisplay
                paise={loan.principalPaise}
                className="mt-1 block text-base sm:text-lg font-semibold"
              />
            </div>
          </div>
        </section>
      </BlurFade>

      {/* Transparent Assumption Disclosure */}
      {loan.scheduleAssumptionNote && (
        <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3.5 text-xs text-foreground-secondary">
          <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span className="text-xs font-semibold text-primary mr-2">Calculation Basis</span>
            <span>{loan.scheduleAssumptionNote}</span>
          </div>
        </div>
      )}

      {/* EMI Schedule — Mobile Cards + Desktop Architectural Table */}
      <Card>
        <CardHeader>
          <CardTitle>EMI Schedule</CardTitle>
          <Badge variant="mono">{installments.length} Installments</Badge>
        </CardHeader>

        {installments.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={<Landmark className="h-5 w-5" />}
              code="No Schedule"
              title="No automated EMI schedule"
              description="Required loan terms were not provided. You can still record individual loan payments or prepayments."
              action={
                <Button size="sm" onClick={openPrepayment}>
                  Record Payment
                </Button>
              }
            />
          </CardContent>
        ) : (
          <>
            {/* Mobile Native Card Rows */}
            <div className="sm:hidden divide-y divide-divider">
              {installments.map((inst) => (
                <div key={inst.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-foreground-muted">
                        #{String(inst.installmentNumber).padStart(2, '0')}
                      </span>
                      <span className="text-xs font-medium text-foreground">
                        {formatDateIN(inst.dueDate)}
                      </span>
                      <Badge
                        variant={
                          inst.status === 'paid'
                            ? 'success'
                            : inst.status === 'overdue'
                              ? 'danger'
                              : inst.status === 'due'
                                ? 'warning'
                                : inst.status === 'partially_paid'
                                  ? 'info'
                                  : 'mono'
                        }
                      >
                        {inst.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-foreground-secondary">
                      <span>
                        Due:{' '}
                        <MoneyDisplay paise={inst.scheduledAmountPaise} className="font-semibold" />
                      </span>
                      {inst.paidAmountPaise > 0 && (
                        <span>
                          Paid: <MoneyDisplay paise={inst.paidAmountPaise} tone="income" />
                        </span>
                      )}
                    </div>
                  </div>

                  {inst.remainingAmountPaise > 0 && inst.status !== 'cancelled' ? (
                    <Button
                      size="sm"
                      variant={inst.status === 'overdue' ? 'danger' : 'secondary'}
                      onClick={() => openInstallmentPayment(inst)}
                    >
                      Pay
                    </Button>
                  ) : (
                    <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Clean Architectural Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-divider bg-background-secondary/70 text-xs font-medium text-foreground-secondary">
                  <tr>
                    <th className="px-5 py-3">#</th>
                    <th className="px-5 py-3">Due Date</th>
                    <th className="px-5 py-3 text-right">Scheduled</th>
                    <th className="px-5 py-3 text-right">Principal</th>
                    <th className="px-5 py-3 text-right">Interest</th>
                    <th className="px-5 py-3 text-right">Paid</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {installments.map((inst) => (
                    <tr key={inst.id} className="hover:bg-surface-elevated/50 transition-colors">
                      <td className="px-5 py-3.5 tabular-nums text-foreground-muted">
                        {String(inst.installmentNumber).padStart(2, '0')}
                      </td>
                      <td className="px-5 py-3.5 tabular-nums whitespace-nowrap">
                        {formatDateIN(inst.dueDate)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <MoneyDisplay paise={inst.scheduledAmountPaise} className="font-medium" />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {inst.principalComponentPaise !== null &&
                        inst.principalComponentPaise !== undefined ? (
                          <MoneyDisplay paise={inst.principalComponentPaise} tone="muted" />
                        ) : (
                          <span className="font-mono text-[10px] text-foreground-muted">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {inst.interestComponentPaise !== null &&
                        inst.interestComponentPaise !== undefined ? (
                          <MoneyDisplay paise={inst.interestComponentPaise} tone="muted" />
                        ) : (
                          <span className="font-mono text-[10px] text-foreground-muted">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <MoneyDisplay
                          paise={inst.paidAmountPaise}
                          tone={inst.paidAmountPaise > 0 ? 'income' : 'muted'}
                        />
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge
                          variant={
                            inst.status === 'paid'
                              ? 'success'
                              : inst.status === 'overdue'
                                ? 'danger'
                                : inst.status === 'due'
                                  ? 'warning'
                                  : inst.status === 'partially_paid'
                                    ? 'info'
                                    : 'mono'
                          }
                        >
                          {inst.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {inst.remainingAmountPaise > 0 && inst.status !== 'cancelled' ? (
                          <Button
                            size="sm"
                            variant={inst.status === 'overdue' ? 'danger' : 'secondary'}
                            onClick={() => openInstallmentPayment(inst)}
                          >
                            Pay
                          </Button>
                        ) : (
                          <span className="text-xs font-medium text-success">Settled</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {/* Recorded Payment History */}
      <Card>
        <CardHeader>
          <CardTitle>Recorded Payments</CardTitle>
          <Link
            href={`/activity?loanId=${loan.id}`}
            className="text-xs font-medium text-primary hover:underline"
          >
            All {detail.paymentTotal} payments →
          </Link>
        </CardHeader>
        {payments.length === 0 ? (
          <CardContent>
            <p className="py-8 text-center text-xs text-foreground-muted">
              No payments recorded yet for this loan.
            </p>
          </CardContent>
        ) : (
          <div className="divide-y divide-divider">
            {payments.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} />
            ))}
          </div>
        )}
      </Card>

      {/* Record EMI / Prepayment Modal */}
      <Dialog open={payModalOpen} onOpenChange={setPayModalOpen}>
        <SheetDialogContent
          systemTag={isPrepayment ? 'Prepayment' : 'EMI Settlement'}
          title={
            selectedInstallment
              ? `Pay EMI #${selectedInstallment.installmentNumber}`
              : 'Record Loan Prepayment'
          }
          subtitle={
            selectedInstallment
              ? `Remaining due: ${formatPaise(selectedInstallment.remainingAmountPaise)} (partial payments supported)`
              : 'Deducts from your selected account and records this loan payment.'
          }
        >
          <form onSubmit={handleSubmitPayment} className="space-y-4">
            <p className="rounded-lg border border-border bg-background-secondary p-3 text-xs text-foreground-secondary">
              For known schedules, partial payments cover scheduled interest first, then principal.
              You can enter your lender’s exact split below. Prepayments reduce tracked principal;
              the original schedule is retained until your lender confirms revised terms.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <FieldLabel htmlFor="emi-amt" requiredMark monoTag="INR">
                  Payment Amount (₹)
                </FieldLabel>
                <Input
                  id="emi-amt"
                  inputMode="decimal"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  required
                  className="font-mono tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="emi-date" requiredMark>
                  Payment Date
                </FieldLabel>
                <Input
                  id="emi-date"
                  name="date"
                  type="date"
                  defaultValue={toISODateIST(new Date())}
                  required
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="emi-acc" requiredMark>
                Debit Account
              </FieldLabel>
              <Select
                id="emi-acc"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <FieldLabel htmlFor="emi-prin">Principal Split (optional)</FieldLabel>
                <Input
                  id="emi-prin"
                  name="principalComponentRupees"
                  inputMode="decimal"
                  placeholder="Leave blank if unknown"
                />
              </div>
              <div>
                <FieldLabel htmlFor="emi-int">Interest Split (optional)</FieldLabel>
                <Input
                  id="emi-int"
                  name="interestComponentRupees"
                  inputMode="decimal"
                  placeholder="Leave blank if unknown"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="emi-notes">Notes</FieldLabel>
              <Textarea id="emi-notes" name="notes" placeholder="UTR or auto-debit reference..." />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setPayModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                Record Payment
              </Button>
            </div>
          </form>
        </SheetDialogContent>
      </Dialog>
    </div>
  );
}
