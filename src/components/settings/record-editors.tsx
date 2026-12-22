'use client';
import { useQuickActions } from '@/components/layout/quick-action-context';
import * as React from 'react';
import { toast } from 'sonner';
import { Dialog, SheetDialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Select, FieldLabel } from '@/components/ui/input';
import { apiFetch } from '@/lib/api/client';
import { paiseToRupeeString } from '@/lib/money/paise';
import type { AccountDTO, CategoryDTO } from '@/types/finance';

export function AccountEditor({
  account,
  onClose,
  onSaved,
}: {
  account: AccountDTO | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { openAction } = useQuickActions();
  const [saving, setSaving] = React.useState(false);
  const [accountType, setAccountType] = React.useState<string>(account?.type || 'bank');

  React.useEffect(() => {
    if (account) setAccountType(account.type);
  }, [account]);

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!account || saving) return;
    const data = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = Object.fromEntries(data);
    const statementDate = String(data.get('statementDate') || '');
    const dueDate = String(data.get('statementDueDate') || '');
    const remainingRupees = String(data.get('statementRemaining') || '');
    delete payload.statementDate;
    delete payload.statementDueDate;
    delete payload.statementRemaining;
    if (statementDate || dueDate || remainingRupees) {
      if (!statementDate || !dueDate || !remainingRupees) {
        toast.error('Enter all three statement details.');
        return;
      }
      payload.statement = { statementDate, dueDate, remainingRupees };
    }
    setSaving(true);
    try {
      await apiFetch(`/api/accounts/${account.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      toast.success('Account updated');
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update account');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={!!account} onOpenChange={(open) => !open && !saving && onClose()}>
      {account && (
        <SheetDialogContent
          title="Edit account"
          subtitle="Update the details. Balance changes belong in your transaction history."
          systemTag={account.type.replaceAll('_', ' ')}
        >
          {!account.isArchived && (
            <Button
              variant="outline"
              className="mb-5 w-full"
              onClick={() => {
                onClose();
                openAction('adjustment', { accountId: account.id });
              }}
            >
              Record a balance correction
            </Button>
          )}
          <form onSubmit={save} className="space-y-4">
            <div>
              <FieldLabel htmlFor="edit-account-name">Account name</FieldLabel>
              <Input
                id="edit-account-name"
                name="name"
                defaultValue={account.name}
                maxLength={80}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="edit-account-type">Account type</FieldLabel>
              <Select
                id="edit-account-type"
                name="type"
                value={accountType}
                onChange={(e) => setAccountType(e.target.value)}
              >
                {['bank', 'cash', 'upi', 'wallet', 'credit_card', 'investment'].map((type) => (
                  <option key={type} value={type}>
                    {type.replaceAll('_', ' ')}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="edit-account-institution">Institution</FieldLabel>
              <Input
                id="edit-account-institution"
                name="institution"
                defaultValue={account.institution}
                maxLength={80}
              />
            </div>
            <div>
              <FieldLabel htmlFor="edit-account-last4">Last four digits</FieldLabel>
              <Input
                id="edit-account-last4"
                name="last4"
                defaultValue={account.last4}
                inputMode="numeric"
                pattern="[0-9]{4}|"
                maxLength={4}
              />
            </div>
            {accountType === 'credit_card' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-divider pt-3">
                <div>
                  <FieldLabel htmlFor="edit-account-limit" monoTag="INR">
                    Credit limit
                  </FieldLabel>
                  <Input
                    id="edit-account-limit"
                    name="creditLimitRupees"
                    inputMode="decimal"
                    defaultValue={
                      account.creditLimitPaise ? paiseToRupeeString(account.creditLimitPaise) : ''
                    }
                    placeholder="200000"
                    className="font-mono tabular-nums"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="edit-account-bill-day">Statement day</FieldLabel>
                  <Input
                    id="edit-account-bill-day"
                    name="billingDay"
                    type="number"
                    min={1}
                    max={31}
                    defaultValue={account.billingDay ?? ''}
                    placeholder="15"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="edit-account-due-day">Due day</FieldLabel>
                  <Input
                    id="edit-account-due-day"
                    name="dueDay"
                    type="number"
                    min={1}
                    max={31}
                    defaultValue={account.dueDay ?? ''}
                    placeholder="5"
                  />
                </div>
              </div>
            )}
            {accountType === 'credit_card' && (
              <fieldset className="space-y-3 border-t border-divider pt-4">
                <legend className="font-semibold text-sm">Record verified statement</legend>
                <p className="text-xs text-foreground-secondary">
                  Optional. Enter the remaining amount and exact dates from your card issuer. Leave
                  blank to keep the previous record. This does not change your ledger balance.
                </p>
                <div>
                  <FieldLabel htmlFor="statement-date">Statement date</FieldLabel>
                  <Input id="statement-date" name="statementDate" type="date" />
                </div>
                <div>
                  <FieldLabel htmlFor="statement-due">Actual due date</FieldLabel>
                  <Input id="statement-due" name="statementDueDate" type="date" />
                </div>
                <div>
                  <FieldLabel htmlFor="statement-rem">Remaining statement amount (INR)</FieldLabel>
                  <Input
                    id="statement-rem"
                    name="statementRemaining"
                    inputMode="decimal"
                    placeholder="0.00"
                  />
                </div>
              </fieldset>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save account
              </Button>
            </div>
          </form>
        </SheetDialogContent>
      )}
    </Dialog>
  );
}
export function CategoryEditor({
  category,
  onClose,
  onSaved,
}: {
  category: CategoryDTO | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [saving, setSaving] = React.useState(false);
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!category || saving) return;
    const data = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await apiFetch(`/api/categories/${category.id}`, {
        method: 'PATCH',
        body: JSON.stringify(Object.fromEntries(data)),
      });
      toast.success('Category updated');
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update category');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={!!category} onOpenChange={(open) => !open && !saving && onClose()}>
      {category && (
        <SheetDialogContent
          title="Edit category"
          subtitle="Choose a name and a color that make sense to you."
          systemTag={category.kind}
        >
          <form onSubmit={save} className="space-y-4">
            <div>
              <FieldLabel htmlFor="edit-category-name">Category name</FieldLabel>
              <Input
                id="edit-category-name"
                name="name"
                defaultValue={category.name}
                maxLength={60}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="edit-category-color">Category color</FieldLabel>
              <Input
                id="edit-category-color"
                name="color"
                type="color"
                defaultValue={category.color}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save category
              </Button>
            </div>
          </form>
        </SheetDialogContent>
      )}
    </Dialog>
  );
}
