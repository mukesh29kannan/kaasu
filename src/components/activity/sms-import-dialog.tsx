'use client';

import * as React from 'react';
import { MessageSquareText } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, SheetDialogContent } from '@/components/ui/dialog';
import { FieldLabel, Input, Select, Textarea } from '@/components/ui/input';
import { apiFetch, createIdempotencyKey } from '@/lib/api/client';
import { matchAccountFromSms, parseTransactionSms } from '@/lib/sms/sms-parser';
import { toISODateIST } from '@/lib/utils/date';
import type { AccountDTO, CategoryDTO } from '@/types/finance';

export function SmsImportDialog({
  open,
  onOpenChange,
  accounts,
  categories,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  onSaved: () => void;
}) {
  const activeAccounts = React.useMemo(() => accounts.filter((a) => !a.isArchived), [accounts]);
  const defaultAccountId =
    activeAccounts.find((a) => a.isDefault)?.id ?? activeAccounts[0]?.id ?? '';

  const [smsText, setSmsText] = React.useState('');
  const [txType, setTxType] = React.useState<'expense' | 'income'>('expense');
  const [amountRupees, setAmountRupees] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [accountId, setAccountId] = React.useState(defaultAccountId);
  const [categoryId, setCategoryId] = React.useState('');
  const [date, setDate] = React.useState(() => toISODateIST(new Date()));
  const [notes, setNotes] = React.useState('');
  const [matchedBankHint, setMatchedBankHint] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [duplicateReview, setDuplicateReview] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setDuplicateReview(null);
    setSmsText('');
    setTxType('expense');
    setAmountRupees('');
    setDescription('');
    setAccountId(defaultAccountId);
    setCategoryId('');
    setDate(toISODateIST(new Date()));
    setNotes('');
    setMatchedBankHint(null);
  }, [open, defaultAccountId]);

  const handleSmsChange = (raw: string) => {
    setSmsText(raw);
    const parsed = parseTransactionSms(raw);
    if (!parsed) {
      setMatchedBankHint(null);
      return;
    }
    setTxType(parsed.type);
    setAmountRupees(parsed.amountRupees);
    setDescription(parsed.description);
    setNotes(parsed.notes);

    const matched = matchAccountFromSms(parsed, activeAccounts);
    if (matched) {
      setAccountId(matched.id);
      setMatchedBankHint(`Matched account: ${matched.name}`);
    } else if (parsed.bankName) {
      setMatchedBankHint(
        `Detected ${parsed.bankName}${parsed.last4 ? ` ••${parsed.last4}` : ''} — select account below`,
      );
    } else {
      setMatchedBankHint('Bank not detected — select account below');
    }
  };

  const filteredCategories = categories.filter((c) => !c.isArchived && c.kind === txType);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!amountRupees.trim() || !description.trim() || !accountId) {
      toast.error('Amount, description, and account are required');
      return;
    }
    setSubmitting(true);
    try {
      const review = JSON.stringify({
        type: txType,
        accountId,
        amountRupees: amountRupees.trim(),
        date: date.trim() || toISODateIST(new Date()),
      });
      if (duplicateReview !== review) {
        const result = await apiFetch<{ possibleDuplicate: boolean }>(
          '/api/transactions/possible-duplicate',
          { method: 'POST', body: review },
        );
        if (result.possibleDuplicate) {
          setDuplicateReview(review);
          return;
        }
      }
      await apiFetch('/api/transactions', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(),
        body: JSON.stringify({
          type: txType,
          amountRupees: amountRupees.trim(),
          date: date.trim() || toISODateIST(new Date()),
          accountId,
          toAccountId: null,
          categoryId: categoryId || null,
          description: description.trim(),
          notes: notes.trim(),
        }),
      });
      toast.success(txType === 'income' ? 'SMS income saved' : 'SMS expense saved');
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save transaction');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SheetDialogContent
        systemTag="SMS Parser"
        title="Parse Bank / UPI SMS"
        subtitle="Paste a debit or credit SMS alert — Kaasu prefills amount, type, and matching bank account."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {duplicateReview && (
            <div
              role="alert"
              className="border border-warning/50 p-3 text-sm text-foreground-secondary"
            >
              A recorded transaction has the same amount, account, type and date. Check Activity
              first. Submit again only if this is a different transaction.
            </div>
          )}
          <div>
            <FieldLabel htmlFor="sms-raw-input">Paste Bank or UPI SMS</FieldLabel>
            <Textarea
              id="sms-raw-input"
              rows={3}
              value={smsText}
              onChange={(e) => handleSmsChange(e.target.value)}
              placeholder="e.g. Amt Sent Rs.450.00 From HDFC Bank A/C *4821 To SWIGGY On 21-12-26"
              className="font-mono text-xs"
            />
            {matchedBankHint && (
              <div className="mt-2 flex items-center justify-between gap-2 border border-border bg-background px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-foreground-secondary">
                  <MessageSquareText className="h-3.5 w-3.5 text-foreground" />
                  {matchedBankHint}
                </span>
                <Badge variant={txType === 'income' ? 'success' : 'danger'}>
                  {txType === 'income' ? 'Credited' : 'Debited'}
                </Badge>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="sms-type" requiredMark>
                Type
              </FieldLabel>
              <Select
                id="sms-type"
                value={txType}
                onChange={(e) => {
                  setTxType(e.target.value as 'expense' | 'income');
                  setCategoryId('');
                }}
              >
                <option value="expense">Expense (Debited)</option>
                <option value="income">Income (Credited)</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="sms-amount" requiredMark>
                Amount (INR)
              </FieldLabel>
              <Input
                id="sms-amount"
                inputMode="decimal"
                placeholder="0.00"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="sms-description" requiredMark>
                Description / Merchant
              </FieldLabel>
              <Input
                id="sms-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Merchant or sender"
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="sms-date" requiredMark>
                Date (IST)
              </FieldLabel>
              <Input
                id="sms-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="sms-account" requiredMark>
                Bank / Account
              </FieldLabel>
              <Select
                id="sms-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                required
              >
                <option value="">Select account...</option>
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                    {acc.last4 ? ` ··${acc.last4}` : ''}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="sms-category">Category</FieldLabel>
              <Select
                id="sms-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Uncategorized</option>
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="sms-notes">Notes</FieldLabel>
            <Textarea
              id="sms-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Save {txType === 'income' ? 'Income' : 'Expense'}
            </Button>
          </div>
        </form>
      </SheetDialogContent>
    </Dialog>
  );
}
