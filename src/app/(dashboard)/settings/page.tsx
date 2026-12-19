'use client';

import { PageIntro } from '@/components/ui/page-intro';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import * as React from 'react';
import { useConfirm } from '@/components/providers/confirm-provider';
import { AccountEditor, CategoryEditor } from '@/components/settings/record-editors';
import { Pencil, RotateCcw } from 'lucide-react';
import { signOut, useSession } from 'next-auth/react';
import {
  Archive,
  Check,
  Download,
  FileJson,
  Plus,
  ShieldAlert,
  Star,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FieldLabel, Input, Select } from '@/components/ui/input';
import { MoneyDisplay } from '@/components/ui/money-display';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';
import { apiFetch, invalidateApiCache, readCachedGet } from '@/lib/api/client';
import { paiseToRupeeString } from '@/lib/money/paise';
import type { UserSettingsDTO } from '@/services/settings.service';
import type { AccountDTO, CategoryDTO, ThemePreference } from '@/types/finance';

const CATEGORY_SWATCHES = [
  '#111111',
  '#404040',
  '#737373',
  '#a3a3a3',
  '#3f7a5e',
  '#b8424c',
] as const;

export default function SettingsPage() {
  const confirm = useConfirm();
  const { update: updateSession } = useSession();
  const { vibe, setVibe } = useKaasuVibe();
  const [editingAccount, setEditingAccount] = React.useState<AccountDTO | null>(null);
  const [editingCategory, setEditingCategory] = React.useState<CategoryDTO | null>(null);
  const [showArchived, setShowArchived] = React.useState(false);
  const {
    openAction,
    refreshCounter,
    triggerRefresh,
    setShowPaise,
    themePreference,
    savePreferences,
  } = useQuickActions();
  const cachedSettings = readCachedGet<UserSettingsDTO>('/api/settings') ?? null;
  const [settings, setSettings] = React.useState<UserSettingsDTO | null>(cachedSettings);
  const [accounts, setAccounts] = React.useState<AccountDTO[]>(
    () => readCachedGet<AccountDTO[]>('/api/accounts?includeArchived=true') ?? [],
  );
  const [categories, setCategories] = React.useState<CategoryDTO[]>(
    () => readCachedGet<CategoryDTO[]>('/api/categories?includeArchived=true') ?? [],
  );
  const [loading, setLoading] = React.useState(!cachedSettings);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [catName, setCatName] = React.useState('');
  const [catKind, setCatKind] = React.useState<'expense' | 'income'>('expense');
  const [catColor, setCatColor] = React.useState<string>(CATEGORY_SWATCHES[0]);
  const [addingCat, setAddingCat] = React.useState(false);

  const beginloadAll = useRequestGate();
  const loadAll = React.useCallback(async () => {
    const isCurrent = beginloadAll();
    setLoading(true);
    setError(null);
    try {
      const [s, a, c] = await Promise.all([
        apiFetch<UserSettingsDTO>('/api/settings'),
        apiFetch<AccountDTO[]>('/api/accounts?includeArchived=true'),
        apiFetch<CategoryDTO[]>('/api/categories?includeArchived=true'),
      ]);
      if (!isCurrent()) return;
      setSettings(s);
      setAccounts(a);
      setCategories(c);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginloadAll]);

  React.useEffect(() => {
    loadAll();
  }, [loadAll, refreshCounter]);

  const handleSaveSettings = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const chosenTheme = String(form.get('theme') || 'light') as ThemePreference;
    setSaving(true);
    try {
      const updated = await savePreferences({
        name: String(form.get('name') || ''),
        theme: chosenTheme,
        defaultAccountId: String(form.get('defaultAccountId') || '') || null,
        showPaise: form.get('showPaise') === 'on',
        monthlyBudgetRupees: String(form.get('monthlyBudgetRupees') || '') || null,
      });
      setSettings(updated);
      await updateSession({ name: updated.name });
      setShowPaise(updated.showPaise);
      toast.success('Preferences updated');
      triggerRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setAddingCat(true);
    try {
      await apiFetch('/api/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: catName.trim(),
          kind: catKind,
          color: catColor,
          icon: 'tag',
        }),
      });
      setCatName('');
      toast.success('Custom category created');
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add category');
    } finally {
      setAddingCat(false);
    }
  };

  const handleArchiveCategory = async (cat: CategoryDTO) => {
    try {
      await apiFetch(`/api/categories/${cat.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isArchived: !cat.isArchived }),
      });
      toast.success(cat.isArchived ? 'Category restored' : 'Category archived');
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to archive category');
    }
  };

  const handleSetDefaultAccount = async (acc: AccountDTO) => {
    try {
      await apiFetch(`/api/accounts/${acc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isDefault: true }),
      });
      toast.success(`"${acc.name}" set as default account`);
      triggerRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update default account');
    }
  };

  const handleArchiveAccount = async (acc: AccountDTO) => {
    const confirmed =
      acc.isArchived ||
      (await confirm({
        title: `Archive ${acc.name}?`,
        message: 'Your history is preserved. Only accounts with a zero balance can be archived.',
        confirmLabel: 'Archive account',
      }));
    if (!confirmed) return;
    try {
      await apiFetch(`/api/accounts/${acc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isArchived: !acc.isArchived }),
      });
      toast.success(acc.isArchived ? 'Account restored' : 'Account archived');
      triggerRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to archive account');
    }
  };

  const handleRevokeSessions = async () => {
    const confirmed = await confirm({
      title: 'Sign out everywhere?',
      message: 'Every active session will be revoked, including this one.',
      confirmLabel: 'Sign out everywhere',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await apiFetch('/api/settings/revoke-sessions', { method: 'POST' });
      invalidateApiCache();
      toast.success('All sessions revoked');
      signOut({ callbackUrl: '/login' });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to revoke sessions');
    }
  };

  if (loading && !settings) return <ListSkeleton rows={5} />;
  if (error || !settings) return <ErrorState message={error || 'Error'} onRetry={loadAll} />;

  return (
    <div className="space-y-6 max-w-4xl">
      <PageIntro>
        <div className="space-y-1">
          <h1 className="page-heading">Settings &amp; Exports</h1>
        </div>
      </PageIntro>

      {/* Profile & Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>Preferences</CardTitle>
          <Badge variant="mono">INR · IST</Badge>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveSettings} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="st-name" requiredMark>
                  Display Name
                </FieldLabel>
                <Input id="st-name" name="name" defaultValue={settings.name} required />
              </div>
              <div>
                <FieldLabel htmlFor="st-email">Account Email</FieldLabel>
                <Input id="st-email" value={settings.email} disabled className="opacity-65" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <FieldLabel htmlFor="st-theme">Appearance</FieldLabel>
                <Select
                  id="st-theme"
                  name="theme"
                  key={themePreference}
                  defaultValue={themePreference ?? settings.theme}
                >
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                  <option value="system">System</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="st-acc">Default Account</FieldLabel>
                <Select
                  id="st-acc"
                  name="defaultAccountId"
                  key={settings.defaultAccountId}
                  defaultValue={settings.defaultAccountId || ''}
                >
                  <option value="">None</option>
                  {accounts
                    .filter((a) => !a.isArchived)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="st-budget" monoTag="INR">
                  Monthly Budget (₹)
                </FieldLabel>
                <Input
                  id="st-budget"
                  name="monthlyBudgetRupees"
                  inputMode="decimal"
                  defaultValue={
                    settings.monthlyBudgetPaise !== null
                      ? paiseToRupeeString(settings.monthlyBudgetPaise)
                      : ''
                  }
                  placeholder="e.g. 50000"
                  className="font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-border bg-background px-4 py-3">
              <div>
                <p className="cred-kicker">KAASU VIBE</p>
                <p className="text-xs text-foreground-secondary mt-1">
                  {vibe === 'tanglish'
                    ? 'Subtle Tamil & Tanglish microcopy ON — financial labels stay crystal clear.'
                    : 'Formal English microcopy across greetings, toasts, and empty states.'}
                </p>
              </div>
              <div
                role="group"
                aria-label="Kaasu language vibe"
                className="inline-flex border border-border bg-surface p-0.5 self-start sm:self-auto shrink-0"
              >
                {(
                  [
                    { id: 'tanglish', label: 'Tanglish' },
                    { id: 'classic', label: 'Classic' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={vibe === opt.id}
                    onClick={() => {
                      setVibe(opt.id);
                      toast.success(
                        opt.id === 'tanglish'
                          ? 'Tanglish mode ON — vaanga boss!'
                          : 'Switched to Classic English',
                      );
                    }}
                    className={`px-3 py-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] transition-colors ${
                      vibe === opt.id
                        ? 'bg-foreground text-background'
                        : 'text-foreground-secondary hover:text-foreground'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-foreground-secondary cursor-pointer select-none">
              <input
                type="checkbox"
                name="showPaise"
                defaultChecked={settings.showPaise}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              Always show paise (.00) in formatted balances
            </label>

            <div className="flex justify-end border-t border-divider pt-4">
              <Button type="submit" variant="primary" loading={saving}>
                Save Preferences
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Inline Archived Visibility Toggle */}
      <div className="flex items-center justify-between px-1 pt-1">
        <label className="inline-flex items-center gap-2.5 text-xs font-medium text-foreground-secondary cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-primary"
          />
          Show archived accounts and categories
        </label>
        <span className="text-[11px] text-foreground-muted">
          {showArchived ? 'Showing all records' : 'Active only'}
        </span>
      </div>

      {/* Accounts & Wallets Management */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Wallets &amp; Banks</CardTitle>
          <Button size="sm" variant="outline" onClick={() => openAction('account')}>
            <Wallet className="h-3.5 w-3.5" />
            Add Account
          </Button>
        </CardHeader>
        <div className="divide-y divide-divider">
          {accounts
            .filter((acc) => showArchived || !acc.isArchived)
            .map((acc) => (
              <div
                key={acc.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 hover:bg-surface-elevated/45 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-medium truncate text-foreground">
                      {acc.name}
                    </span>
                    {acc.isDefault && <Badge variant="default">Default</Badge>}
                    {acc.isArchived && <Badge variant="mono">Archived</Badge>}
                  </div>
                  <p className="text-xs capitalize text-foreground-secondary mt-0.5">
                    {acc.type.replace(/_/g, ' ')}
                    {acc.institution ? ` · ${acc.institution}` : ''}
                    {acc.last4 ? ` · •••• ${acc.last4}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                  <MoneyDisplay paise={acc.currentBalancePaise} className="text-sm font-semibold" />
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Edit ${acc.name}`}
                      onClick={() => setEditingAccount(acc)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    {!acc.isDefault && !acc.isArchived && (
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Set as default account"
                        aria-label={`Set ${acc.name} as default`}
                        onClick={() => handleSetDefaultAccount(acc)}
                      >
                        <Star className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Default</span>
                      </Button>
                    )}
                    {(accounts.filter((a) => !a.isArchived).length > 1 || acc.isArchived) && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`${acc.isArchived ? 'Restore' : 'Archive'} ${acc.name}`}
                        disabled={!acc.isArchived && acc.currentBalancePaise !== 0}
                        title={
                          acc.currentBalancePaise !== 0
                            ? 'Transfer the balance before archiving'
                            : `${acc.isArchived ? 'Restore' : 'Archive'} ${acc.name}`
                        }
                        onClick={() => handleArchiveAccount(acc)}
                        className="text-foreground-muted hover:text-danger hover:bg-danger/10"
                      >
                        {acc.isArchived ? (
                          <RotateCcw className="h-3.5 w-3.5" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
        </div>
      </Card>

      {/* Category Management */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Categories</CardTitle>
          <Badge variant="mono">{categories.filter((cat) => !cat.isArchived).length} active</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleAddCategory} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <Input
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  aria-label="Category name"
                  maxLength={60}
                  placeholder="Create custom category..."
                  required
                />
              </div>
              <div className="sm:col-span-3">
                <Select
                  value={catKind}
                  onChange={(e) => setCatKind(e.target.value as 'expense' | 'income')}
                  aria-label="Category kind"
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </Select>
              </div>
              <div className="sm:col-span-3">
                <Button type="submit" loading={addingCat} className="w-full h-11 sm:h-10">
                  <Plus className="h-4 w-4" />
                  Add Category
                </Button>
              </div>
            </div>

            {/* Curated Swatch Picker */}
            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              <span className="text-xs font-medium text-foreground-secondary">Color</span>
              <div className="color-swatches grid grid-cols-6 gap-2 max-w-[260px] flex-1">
                {CATEGORY_SWATCHES.map((swatch) => {
                  const selected = catColor === swatch;
                  return (
                    <button
                      key={swatch}
                      type="button"
                      aria-label={`Select color ${swatch}`}
                      onClick={() => setCatColor(swatch)}
                      aria-pressed={selected}
                      className={`flex h-8 w-full items-center justify-center rounded-lg border transition-transform ${
                        selected
                          ? 'scale-105 border-foreground'
                          : 'border-border/70 hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch }}
                    >
                      {selected && <Check className="h-3.5 w-3.5 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </form>
        </CardContent>

        <div className="grid grid-cols-1 sm:grid-cols-2 border-t border-divider divide-y divide-divider sm:divide-y-0">
          {categories
            .filter((cat) => showArchived || !cat.isArchived)
            .map((cat) => (
              <div
                key={cat.id}
                className="group flex items-center justify-between px-4 sm:px-5 py-2.5 sm:border-b sm:odd:border-r border-divider hover:bg-surface-elevated/45 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="text-[13px] font-medium truncate text-foreground">
                    {cat.name}
                  </span>
                  <span className="text-[11px] capitalize text-foreground-muted">{cat.kind}</span>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Edit ${cat.name}`}
                    onClick={() => setEditingCategory(cat)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  {!cat.isSystem && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`${cat.isArchived ? 'Restore' : 'Archive'} ${cat.name}`}
                      onClick={() => handleArchiveCategory(cat)}
                      className="text-foreground-muted hover:bg-danger/10 hover:text-danger"
                    >
                      {cat.isArchived ? (
                        <RotateCcw className="h-3.5 w-3.5" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  )}
                </div>
              </div>
            ))}
        </div>
      </Card>

      {/* Data Export & Portability */}
      <Card>
        <CardHeader>
          <CardTitle>Export Your Data</CardTitle>
          <Badge variant="mono">Private Export</Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href="/api/export?format=csv"
            download
            className="group flex items-center justify-between rounded-lg p-3 hover:bg-surface-elevated/60 transition-colors"
          >
            <div>
              <p className="text-sm font-medium text-foreground">Transactions CSV</p>
              <p className="text-xs text-foreground-muted mt-0.5">Spreadsheet-ready INR ledger</p>
            </div>
            <Download className="h-4 w-4 text-primary shrink-0" />
          </a>

          <a
            href="/api/export?format=json"
            download
            className="group flex items-center justify-between rounded-lg p-3 hover:bg-surface-elevated/60 transition-colors"
          >
            <div>
              <p className="text-sm font-medium text-foreground">Full Snapshot JSON</p>
              <p className="text-xs text-foreground-muted mt-0.5">
                Accounts, people, loans &amp; summaries
              </p>
            </div>
            <FileJson className="h-4 w-4 text-primary shrink-0" />
          </a>
        </CardContent>
      </Card>

      <AccountEditor
        account={editingAccount}
        onClose={() => setEditingAccount(null)}
        onSaved={triggerRefresh}
      />
      <CategoryEditor
        category={editingCategory}
        onClose={() => setEditingCategory(null)}
        onSaved={triggerRefresh}
      />
      {/* Security & Session Control */}
      <Card className="border-danger/25">
        <CardHeader>
          <div className="flex items-center gap-2 text-danger">
            <ShieldAlert className="h-4 w-4" />
            <CardTitle className="text-danger">Active Sessions</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-foreground-secondary leading-relaxed max-w-lg">
            Immediately invalidate every active KAASU session across all browsers and mobile
            devices. You will need to sign in again.
          </p>
          <Button variant="danger" size="sm" onClick={handleRevokeSessions} className="shrink-0">
            Revoke All Sessions
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
