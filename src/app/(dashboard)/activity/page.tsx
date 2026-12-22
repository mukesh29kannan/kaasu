'use client';

import { useConfirm } from '@/components/providers/confirm-provider';
import { PageIntro } from '@/components/ui/page-intro';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Download,
  MessageSquareText,
  Plus,
  Search,
  SlidersHorizontal,
  Undo2,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FieldLabel, Input, Select, Textarea } from '@/components/ui/input';
import { Dialog, SheetDialogContent } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { TransactionRow } from '@/components/ui/transaction-row';
import { SmsImportDialog } from '@/components/activity/sms-import-dialog';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { apiFetch, readCachedGet } from '@/lib/api/client';
import { formatDateIN, toISODateIST } from '@/lib/utils/date';
import type { AccountDTO, CategoryDTO, TransactionDTO, TransactionType } from '@/types/finance';
import type { PaginatedTransactions } from '@/services/transaction.service';

function formatGroupDateHeading(isoDay: string): string {
  const today = toISODateIST(new Date());
  const yesterday = toISODateIST(new Date(Date.now() - 86_400_000));
  if (isoDay === today) return 'Today';
  if (isoDay === yesterday) return 'Yesterday';
  return formatDateIN(`${isoDay}T12:00:00+05:30`);
}

function ActivityContent() {
  const confirm = useConfirm();
  const router = useRouter();
  const searchParams = useSearchParams();
  const personFilter = searchParams.get('personId');
  const loanFilter = searchParams.get('loanId');
  const { openAction, refreshCounter, triggerRefresh } = useQuickActions();

  const [accounts, setAccounts] = React.useState<AccountDTO[]>(
    () => readCachedGet<AccountDTO[]>('/api/accounts?includeArchived=true') ?? [],
  );
  const [categories, setCategories] = React.useState<CategoryDTO[]>(
    () => readCachedGet<CategoryDTO[]>('/api/categories?includeArchived=true') ?? [],
  );
  const [search, setSearch] = React.useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = React.useState(search);
  const [filtersOpen, setFiltersOpen] = React.useState(
    Boolean(searchParams.get('accountId') || searchParams.get('categoryId')),
  );
  const [typeFilter, setTypeFilter] = React.useState<string>('');
  const [accountFilter, setAccountFilter] = React.useState<string>(
    searchParams.get('accountId') || '',
  );
  const [categoryFilter, setCategoryFilter] = React.useState<string>(
    searchParams.get('categoryId') || '',
  );
  const [startDate, setStartDate] = React.useState<string>('');
  const [endDate, setEndDate] = React.useState<string>('');
  const [sortBy, setSortBy] = React.useState<'date' | 'amountPaise'>('date');
  const [sortOrder, setSortOrder] = React.useState<'desc' | 'asc'>('desc');
  const [page, setPage] = React.useState(1);

  const params = new URLSearchParams({ page: String(page), limit: '25', sortBy, sortOrder });
  if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
  if (typeFilter) params.set('type', typeFilter);
  if (accountFilter) params.set('accountId', accountFilter);
  if (personFilter) params.set('personId', personFilter);
  if (loanFilter) params.set('loanId', loanFilter);
  if (categoryFilter) params.set('categoryId', categoryFilter);
  if (startDate) params.set('startDate', startDate);
  if (endDate) params.set('endDate', endDate);
  const queryUrl = `/api/transactions?${params.toString()}`;
  const [loadedPage, setLoadedPage] = React.useState(() => ({
    url: queryUrl,
    data: readCachedGet<PaginatedTransactions>(queryUrl) ?? null,
  }));
  const pageData =
    loadedPage.url === queryUrl
      ? loadedPage.data
      : (readCachedGet<PaginatedTransactions>(queryUrl) ?? null);
  const [loading, setLoading] = React.useState(!pageData);
  const [error, setError] = React.useState<{ url: string; message: string } | null>(null);
  const awaitingResults =
    !pageData && (loading || loadedPage.url !== queryUrl) && error?.url !== queryUrl;

  const [editingTx, setEditingTx] = React.useState<TransactionDTO | null>(null);
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [smsOpen, setSmsOpen] = React.useState(false);

  React.useEffect(() => {
    if (search === debouncedSearch) return;
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 240);
    return () => clearTimeout(t);
  }, [search, debouncedSearch]);

  const loadLookups = React.useCallback(async () => {
    try {
      const [accs, cats] = await Promise.all([
        apiFetch<AccountDTO[]>('/api/accounts?includeArchived=true'),
        apiFetch<CategoryDTO[]>('/api/categories?includeArchived=true'),
      ]);
      setAccounts(accs);
      setCategories(cats);
    } catch {
      // handled in main load
    }
  }, []);

  const beginloadTransactions = useRequestGate();
  const loadTransactions = React.useCallback(async () => {
    const isCurrent = beginloadTransactions();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<PaginatedTransactions>(queryUrl);
      if (!isCurrent()) return;
      setLoadedPage({ url: queryUrl, data: res });
    } catch (err) {
      if (!isCurrent()) return;
      setError({
        url: queryUrl,
        message: err instanceof Error ? err.message : 'Failed to load transactions',
      });
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginloadTransactions, queryUrl]);

  React.useEffect(() => {
    loadLookups();
  }, [loadLookups, refreshCounter]);

  React.useEffect(() => {
    loadTransactions();
  }, [loadTransactions, refreshCounter]);

  const handleReverse = async (tx: TransactionDTO) => {
    const confirmed = await confirm({
      title: 'Reverse this entry?',
      message: `“${tx.description}” will be undone with an audited counter-entry. Your history stays intact.`,
      confirmLabel: 'Reverse entry',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/transactions/${tx.id}`, { method: 'DELETE' });
      toast.success('Transaction reversed');
      setEditingTx(null);
      triggerRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reverse transaction');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingTx) return;
    const form = new FormData(e.currentTarget);
    setSavingEdit(true);
    try {
      await apiFetch(`/api/transactions/${editingTx.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          description: String(form.get('description') || ''),
          notes: String(form.get('notes') || ''),
          date: String(form.get('date') || ''),
          categoryId: String(form.get('categoryId') || '') || null,
        }),
      });
      toast.success('Transaction updated');
      setEditingTx(null);
      triggerRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update transaction');
    } finally {
      setSavingEdit(false);
    }
  };

  const resetFilters = () => {
    router.replace('/activity');
    setSearch('');
    setTypeFilter('');
    setAccountFilter('');
    setCategoryFilter('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const activeFilterCount = [typeFilter, accountFilter, categoryFilter, startDate, endDate].filter(
    Boolean,
  ).length;

  // Group transactions cleanly by IST calendar day
  const groupedByDate = React.useMemo(() => {
    if (!pageData?.items) return [];
    const map = new Map<string, TransactionDTO[]>();
    for (const tx of pageData.items) {
      const dayKey = toISODateIST(tx.date);
      const list = map.get(dayKey) ?? [];
      list.push(tx);
      map.set(dayKey, list);
    }
    return Array.from(map.entries()).map(([dayKey, items]) => ({
      dayKey,
      label: formatGroupDateHeading(dayKey),
      items,
    }));
  }, [pageData]);

  const txTypes: Array<{ value: TransactionType; label: string }> = [
    { value: 'expense', label: 'Expense' },
    { value: 'income', label: 'Income' },
    { value: 'transfer', label: 'Transfer' },
    { value: 'money_lent', label: 'Money Lent' },
    { value: 'money_borrowed', label: 'Money Borrowed' },
    { value: 'repayment_received', label: 'Repayment Received' },
    { value: 'repayment_paid', label: 'Repayment Paid' },
    { value: 'emi_payment', label: 'EMI Payment' },
    { value: 'adjustment', label: 'Adjustment' },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <PageIntro className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="page-heading">Transactions</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" onClick={() => openAction('expense')}>
            <Plus className="h-3.5 w-3.5" />
            New Entry
          </Button>
          <Button size="sm" variant="secondary" onClick={() => router.push('/statement-import')}>Import CSV</Button>
          <Button size="sm" variant="secondary" onClick={() => setSmsOpen(true)}>
            <MessageSquareText className="h-3.5 w-3.5" />
            Parse SMS
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openAction('account')}>
            <Wallet className="h-3.5 w-3.5" />
            Account
          </Button>
          <Button asChild size="sm" variant="ghost">
            <a href="/api/export?format=csv" download aria-label="Export CSV">
              <Download className="h-3.5 w-3.5" />
              <span>
                Export<span className="max-[360px]:hidden"> CSV</span>
              </span>
            </a>
          </Button>
        </div>
      </PageIntro>

      {(personFilter || loanFilter) && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 p-3 text-sm text-primary">
          <span>{personFilter ? 'History for this person' : 'Payments for this loan'}</span>
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            View all activity
          </Button>
        </div>
      )}
      {/* Search and filters */}
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search transactions"
              placeholder="Search transactions"
              className={search ? 'pl-10 pr-14' : 'pl-10 pr-3'}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch('')}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-md text-foreground-muted hover:text-foreground transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Button
            variant={filtersOpen || activeFilterCount > 0 ? 'secondary' : 'outline'}
            aria-label="Filters"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((o) => !o)}
            className="shrink-0"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="ml-0.5 flex h-5 w-5 items-center justify-center rounded bg-primary text-[10px] font-bold text-primary-foreground">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </div>

        {filtersOpen && (
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <FieldLabel htmlFor="f-type">Type</FieldLabel>
                  <Select
                    id="f-type"
                    value={typeFilter}
                    onChange={(e) => {
                      setTypeFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All Types</option>
                    {txTypes.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <FieldLabel htmlFor="f-acc">Account</FieldLabel>
                  <Select
                    id="f-acc"
                    value={accountFilter}
                    onChange={(e) => {
                      setAccountFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All Accounts</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <FieldLabel htmlFor="f-cat">Category</FieldLabel>
                  <Select
                    id="f-cat"
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.kind})
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end border-t border-border pt-3">
                <div>
                  <FieldLabel htmlFor="f-start">From Date</FieldLabel>
                  <Input
                    id="f-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="f-end">To Date</FieldLabel>
                  <Input
                    id="f-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <FieldLabel htmlFor="f-sort">Sort Order</FieldLabel>
                    <Select
                      id="f-sort"
                      value={`${sortBy}:${sortOrder}`}
                      onChange={(e) => {
                        const [s, o] = e.target.value.split(':') as [
                          'date' | 'amountPaise',
                          'asc' | 'desc',
                        ];
                        setSortBy(s);
                        setSortOrder(o);
                        setPage(1);
                      }}
                    >
                      <option value="date:desc">Newest first</option>
                      <option value="date:asc">Oldest first</option>
                      <option value="amountPaise:desc">Highest amount</option>
                      <option value="amountPaise:asc">Lowest amount</option>
                    </Select>
                  </div>
                  {activeFilterCount > 0 && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={resetFilters}
                      title="Clear filters"
                      aria-label="Clear filters"
                      className="mt-5"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Date-Grouped Transactions Feed */}
      {awaitingResults ? (
        <ListSkeleton rows={6} />
      ) : error?.url === queryUrl ? (
        <ErrorState message={error.message} onRetry={loadTransactions} />
      ) : !pageData || pageData.items.length === 0 ? (
        <EmptyState
          code="No Matches"
          title="No matching transactions"
          description="Try clearing your filters or record a new expense, income, or transfer."
          action={
            <Button size="sm" onClick={() => openAction('expense')}>
              Add Transaction
            </Button>
          }
        />
      ) : (
        <div
          aria-busy={loading}
          className={`space-y-6 transition-opacity duration-150 ${loading ? 'opacity-70' : 'opacity-100'}`}
        >
          <div className="flex items-center justify-between px-1">
            <span className="editorial-eyebrow">{pageData.total} Entries</span>
            <span className="text-xs tabular-nums text-foreground-muted">
              Page {pageData.page} of {pageData.totalPages}
            </span>
          </div>

          {groupedByDate.map((group) => (
            <section key={group.dayKey} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold text-foreground">{group.label}</h2>
                <span className="text-xs tabular-nums text-foreground-muted">
                  {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              <Card className="overflow-hidden">
                <div className="divide-y divide-divider">
                  {group.items.map((tx) => (
                    <TransactionRow
                      key={tx.id}
                      tx={tx}
                      compactDate
                      onSelect={(t) => setEditingTx(t)}
                      onReverse={handleReverse}
                    />
                  ))}
                </div>
              </Card>
            </section>
          ))}

          {pageData.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="font-mono text-xs text-foreground-secondary">
                {pageData.page} / {pageData.totalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= pageData.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Luxury Receipt-Style Transaction Detail & Edit Sheet */}
      <Dialog open={editingTx !== null} onOpenChange={(o) => !o && setEditingTx(null)}>
        {editingTx && (
          <SheetDialogContent
            systemTag={editingTx.type.replace(/_/g, ' ')}
            title="Transaction Receipt"
            subtitle="Update details below, or reverse this entry to undo its balance impact."
          >
            <div className="vault-card mb-5 rounded-2xl border border-white/[0.1] p-5 text-foreground">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-foreground-secondary">
                    Amount
                  </p>
                  <MoneyDisplay
                    paise={editingTx.amountPaise}
                    className="mt-1 block text-3xl font-semibold text-foreground"
                  />
                </div>
                <Badge variant={editingTx.isReversed ? 'danger' : 'default'}>
                  {editingTx.isReversed ? 'Reversed' : 'Posted'}
                </Badge>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-white/[0.1] pt-3 text-xs text-foreground-secondary">
                <span>{formatDateIN(editingTx.date)}</span>
                <span>·</span>
                <span>{editingTx.accountName}</span>
                {editingTx.toAccountName && (
                  <>
                    <span className="text-primary">→</span>
                    <span>{editingTx.toAccountName}</span>
                  </>
                )}
              </div>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <FieldLabel htmlFor="edit-desc" requiredMark>
                  Description
                </FieldLabel>
                <Input
                  id="edit-desc"
                  name="description"
                  defaultValue={editingTx.description}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <FieldLabel htmlFor="edit-date" requiredMark>
                    Date
                  </FieldLabel>
                  <Input
                    id="edit-date"
                    name="date"
                    type="date"
                    defaultValue={toISODateIST(editingTx.date)}
                    required
                  />
                </div>
                {(editingTx.type === 'expense' || editingTx.type === 'income') && (
                  <div>
                    <FieldLabel htmlFor="edit-cat">Category</FieldLabel>
                    <Select
                      id="edit-cat"
                      name="categoryId"
                      defaultValue={editingTx.categoryId || ''}
                    >
                      <option value="">Uncategorized</option>
                      {categories
                        .filter((c) => c.kind === editingTx.type)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </Select>
                  </div>
                )}
              </div>

              <div>
                <FieldLabel htmlFor="edit-notes">Notes</FieldLabel>
                <Textarea id="edit-notes" name="notes" defaultValue={editingTx.notes || ''} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
                {!editingTx.isReversed &&
                !editingTx.reversesTransactionId &&
                !editingTx.obligationId &&
                !editingTx.loanId &&
                ['expense', 'income', 'transfer', 'adjustment'].includes(editingTx.type) ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => handleReverse(editingTx)}
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Reverse Entry
                  </Button>
                ) : (
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-foreground-muted">
                    Managed in Lending or Loans
                  </span>
                )}

                <div className="flex items-center gap-2">
                  <Button type="button" variant="secondary" onClick={() => setEditingTx(null)}>
                    Close
                  </Button>
                  <Button type="submit" loading={savingEdit}>
                    Save Changes
                  </Button>
                </div>
              </div>
            </form>
          </SheetDialogContent>
        )}
      </Dialog>

      <SmsImportDialog
        open={smsOpen}
        onOpenChange={setSmsOpen}
        accounts={accounts}
        categories={categories}
        onSaved={triggerRefresh}
      />
    </div>
  );
}

function ActivityRoute() {
  const params = useSearchParams();
  // A linked ledger is a different view; start with its filters rather than briefly
  // rendering the previously visited account or person's transactions.
  return <ActivityContent key={params.toString()} />;
}

export default function ActivityPage() {
  return (
    <React.Suspense fallback={<ListSkeleton rows={6} />}>
      <ActivityRoute />
    </React.Suspense>
  );
}
