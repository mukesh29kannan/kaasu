'use client';

import { PageIntro } from '@/components/ui/page-intro';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Bell, HandCoins, Mail, Pencil, Phone, Receipt } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FieldLabel, Input, Textarea } from '@/components/ui/input';
import { Dialog, SheetDialogContent } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState, ErrorState, ListSkeleton, StatCardSkeleton } from '@/components/ui/states';
import { TransactionRow } from '@/components/ui/transaction-row';
import { PaymentReminderDialog } from '@/components/people/payment-reminder-dialog';
import { ContactPickerButton } from '@/components/people/contact-picker-button';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { apiFetch, readCachedGet } from '@/lib/api/client';
import { formatDateIN } from '@/lib/utils/date';
import type { PaymentReminderTarget } from '@/lib/reminders/payment-reminder';
import type { PersonDetailDTO } from '@/services/person.service';
import type { ObligationDTO } from '@/types/finance';

export default function PersonDetailPage() {
  const params = useParams<{ id: string }>();
  const { openAction, refreshCounter, triggerRefresh } = useQuickActions();
  const cachedDetail = params?.id
    ? (readCachedGet<PersonDetailDTO>(`/api/people/${params.id}`) ?? null)
    : null;
  const [detail, setDetail] = React.useState<PersonDetailDTO | null>(cachedDetail);
  const [loading, setLoading] = React.useState(!cachedDetail);
  const [error, setError] = React.useState<string | null>(null);
  const [editOpen, setEditOpen] = React.useState(false);
  const [savingPerson, setSavingPerson] = React.useState(false);
  const [remindTarget, setRemindTarget] = React.useState<PaymentReminderTarget | null>(null);

  const beginloadDetail = useRequestGate();
  const loadDetail = React.useCallback(async () => {
    const isCurrent = beginloadDetail();
    if (!params?.id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<PersonDetailDTO>(`/api/people/${params.id}`);
      if (!isCurrent()) return;
      setDetail(data);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : 'Failed to load person details');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginloadDetail, params?.id]);

  React.useEffect(() => {
    loadDetail();
  }, [loadDetail, refreshCounter]);

  const handleEditPerson = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!detail) return;
    const form = new FormData(e.currentTarget);
    setSavingPerson(true);
    try {
      await apiFetch(`/api/people/${detail.person.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: String(form.get('name') || ''),
          phone: String(form.get('phone') || ''),
          email: String(form.get('email') || ''),
          description: String(form.get('description') || ''),
          notes: String(form.get('notes') || ''),
        }),
      });
      toast.success('Person details updated');
      setEditOpen(false);
      triggerRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update person');
    } finally {
      setSavingPerson(false);
    }
  };

  if (loading && !detail) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <ListSkeleton rows={4} />
      </div>
    );
  }

  if (error || !detail) {
    return <ErrorState message={error || 'Person not found'} onRetry={loadDetail} />;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageIntro className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Link
            href="/people"
            className="inline-flex items-center gap-1.5 text-xs text-foreground-secondary hover:text-primary transition-colors mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All People
          </Link>
          <h1 className="page-heading">{detail.person.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-foreground-secondary">
            {detail.person.description && <span>{detail.person.description}</span>}
            {detail.person.phone && (
              <span className="inline-flex items-center gap-1 font-mono">
                <Phone className="h-3 w-3" /> {detail.person.phone}
              </span>
            )}
            {detail.person.email && (
              <span className="inline-flex items-center gap-1 font-mono">
                <Mail className="h-3 w-3" /> {detail.person.email}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {detail.outstandingReceivablesPaise > 0 && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setRemindTarget({
                  personId: detail.person.id,
                  personName: detail.person.name,
                  phone: detail.person.phone,
                  email: detail.person.email,
                  totalRemainingPaise: detail.outstandingReceivablesPaise,
                  obligations: detail.lendingRecords,
                })
              }
            >
              <Bell className="h-3.5 w-3.5 text-income" />
              Remind
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => openAction('lend', { personId: detail.person.id })}
          >
            <HandCoins className="h-3.5 w-3.5 text-primary" />
            Lend
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => openAction('borrow', { personId: detail.person.id })}
          >
            <HandCoins className="h-3.5 w-3.5" />
            Borrow
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => openAction('repayment', { personId: detail.person.id })}
          >
            <Receipt className="h-3.5 w-3.5" />
            Record Repayment
          </Button>
        </div>
      </PageIntro>

      {/* Counterparty Summary Banner (Receivables & Payables Never Offset) */}
      <section className="detail-summary rounded-xl border border-border bg-surface p-5 sm:p-6 text-foreground">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <p className="text-sm font-medium text-foreground-secondary">Outstanding Receivable</p>
            <MoneyDisplay
              paise={detail.outstandingReceivablesPaise}
              tone={detail.outstandingReceivablesPaise > 0 ? 'info' : 'muted'}
              className="mt-2 block text-3xl font-semibold leading-[1.12] tracking-[-0.025em]"
            />
            <p className="text-xs text-foreground-secondary mt-1.5">
              They currently owe you · Lifetime lent:{' '}
              <MoneyDisplay paise={detail.totalLentPaise} className="text-xs text-foreground" /> (
              {detail.lendingRecords.length})
            </p>
          </div>

          <div className="detail-summary-secondary sm:pl-6">
            <p className="text-sm font-medium text-foreground-secondary">Outstanding Payable</p>
            <MoneyDisplay
              paise={detail.outstandingPayablesPaise}
              tone={detail.outstandingPayablesPaise > 0 ? 'expense' : 'muted'}
              className="mt-2 block text-3xl font-semibold leading-[1.12] tracking-[-0.025em]"
            />
            <p className="text-xs text-foreground-secondary mt-1.5">
              You currently owe them · Lifetime borrowed:{' '}
              <MoneyDisplay paise={detail.totalBorrowedPaise} className="text-xs text-foreground" />{' '}
              ({detail.borrowingRecords.length})
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ObligationHistoryCard
          title="Lending Records"
          records={detail.lendingRecords}
          onRepay={(obligationId) =>
            openAction('repayment', { personId: detail.person.id, obligationId })
          }
          onRemind={(record) =>
            setRemindTarget({
              personId: detail.person.id,
              personName: detail.person.name,
              phone: detail.person.phone,
              email: detail.person.email,
              totalRemainingPaise: record.remainingAmountPaise,
              obligations: [record],
            })
          }
        />
        <ObligationHistoryCard
          title="Borrowing Records"
          records={detail.borrowingRecords}
          onRepay={(obligationId) =>
            openAction('repayment', { personId: detail.person.id, obligationId })
          }
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity Timeline</CardTitle>
          <Link
            href={`/activity?personId=${detail.person.id}`}
            className="text-xs font-medium text-primary hover:underline"
          >
            All {detail.transactionTotal} entries →
          </Link>
        </CardHeader>
        {detail.transactions.length === 0 ? (
          <CardContent>
            <EmptyState
              code="No Activity"
              title="No activity yet"
              description="Lending, borrowing, and repayments with this person will appear here."
            />
          </CardContent>
        ) : (
          <div className="divide-y divide-divider">
            {detail.transactions.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} />
            ))}
          </div>
        )}
      </Card>
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <SheetDialogContent
          systemTag="Contact"
          title={`Edit ${detail.person.name}`}
          subtitle="Update contact details or notes for this person."
        >
          <form onSubmit={handleEditPerson} className="space-y-4">
            <ContactPickerButton
              className="w-full"
              label="Import from Contact List"
              onSelect={(picked) => {
                const nameEl = document.getElementById('ep-name') as HTMLInputElement | null;
                const phoneEl = document.getElementById('ep-phone') as HTMLInputElement | null;
                const emailEl = document.getElementById('ep-email') as HTMLInputElement | null;
                if (nameEl && picked.name) nameEl.value = picked.name;
                if (phoneEl && picked.phone) phoneEl.value = picked.phone;
                if (emailEl && picked.email) emailEl.value = picked.email;
              }}
            />
            <div>
              <FieldLabel htmlFor="ep-name" requiredMark>
                Full Name
              </FieldLabel>
              <Input id="ep-name" name="name" defaultValue={detail.person.name} required />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <FieldLabel htmlFor="ep-phone">Phone</FieldLabel>
                <Input id="ep-phone" name="phone" defaultValue={detail.person.phone || ''} />
              </div>
              <div>
                <FieldLabel htmlFor="ep-email">Email</FieldLabel>
                <Input
                  id="ep-email"
                  name="email"
                  type="email"
                  defaultValue={detail.person.email || ''}
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="ep-desc">Relationship / Context</FieldLabel>
              <Input
                id="ep-desc"
                name="description"
                defaultValue={detail.person.description || ''}
              />
            </div>
            <div>
              <FieldLabel htmlFor="ep-notes">Notes</FieldLabel>
              <Textarea id="ep-notes" name="notes" defaultValue={detail.person.notes || ''} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingPerson}>
                Save Changes
              </Button>
            </div>
          </form>
        </SheetDialogContent>
      </Dialog>

      <PaymentReminderDialog target={remindTarget} onClose={() => setRemindTarget(null)} />
    </div>
  );
}

function ObligationHistoryCard({
  title,
  records,
  onRepay,
  onRemind,
}: {
  title: string;
  records: ObligationDTO[];
  onRepay: (obligationId: string) => void;
  onRemind?: (record: ObligationDTO) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <Badge variant="mono">{records.length}</Badge>
      </CardHeader>
      <CardContent>
        {records.length === 0 ? (
          <p className="py-5 text-center text-sm text-foreground-secondary">No records yet.</p>
        ) : (
          <div className="divide-y-0">
            {records.map((r) => (
              <div
                key={r.id}
                className="border-b last:border-b-0 border-divider px-0 py-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <MoneyDisplay
                      paise={r.originalAmountPaise}
                      className="text-base font-semibold"
                    />
                    <span className="ml-2 text-xs text-foreground-secondary">
                      {formatDateIN(r.date)}
                    </span>
                  </div>
                  <Badge
                    variant={
                      r.status === 'settled'
                        ? 'success'
                        : r.status === 'overdue'
                          ? 'danger'
                          : r.status === 'partially_repaid'
                            ? 'info'
                            : 'warning'
                    }
                  >
                    {r.status.replace(/_/g, ' ')}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-xs text-foreground-secondary">
                  <span>
                    Repaid: <MoneyDisplay paise={r.repaidAmountPaise} className="text-xs" />
                  </span>
                  <span>
                    Remaining:{' '}
                    <MoneyDisplay
                      paise={r.remainingAmountPaise}
                      className="text-xs font-semibold"
                    />
                  </span>
                </div>
                {r.expectedRepaymentDate && (
                  <p className="text-xs text-foreground-secondary">
                    DUE · {formatDateIN(r.expectedRepaymentDate)}
                  </p>
                )}
                {r.notes && <p className="text-xs text-foreground-secondary">{r.notes}</p>}
                {r.remainingAmountPaise > 0 && (
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => onRepay(r.id)}>
                      Record Repayment
                    </Button>
                    {onRemind && r.direction === 'lent' && (
                      <Button size="sm" variant="secondary" onClick={() => onRemind(r)}>
                        <Bell className="h-3.5 w-3.5" />
                        Remind
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
