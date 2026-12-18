'use client';

import { PageIntro } from '@/components/ui/page-intro';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, HandCoins, Search, UserPlus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { apiFetch, readCachedGet } from '@/lib/api/client';
import type { PersonBalanceSummary } from '@/types/finance';

export default function PeoplePage() {
  const { openAction, refreshCounter } = useQuickActions();
  const initialPeople = readCachedGet<PersonBalanceSummary[]>('/api/people');
  const [people, setPeople] = React.useState<PersonBalanceSummary[]>(initialPeople ?? []);
  const [hasLoaded, setHasLoaded] = React.useState(Boolean(initialPeople));
  const [search, setSearch] = React.useState('');
  const [loading, setLoading] = React.useState(!initialPeople);
  const [error, setError] = React.useState<string | null>(null);

  const beginloadPeople = useRequestGate();
  const loadPeople = React.useCallback(async () => {
    const isCurrent = beginloadPeople();
    setLoading(true);
    setError(null);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const data = await apiFetch<PersonBalanceSummary[]>(`/api/people${q}`);
      if (!isCurrent()) return;
      setPeople(data);
      setHasLoaded(true);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : 'Failed to load people');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginloadPeople, search]);

  React.useEffect(() => {
    if (!search.trim()) {
      void loadPeople();
      return;
    }
    const t = setTimeout(loadPeople, 200);
    return () => clearTimeout(t);
  }, [loadPeople, refreshCounter, search]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageIntro className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="page-heading">People</h1>
          <p className="text-xs text-foreground-secondary">
            See what each person owes you and what you owe them.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => openAction('lend')}>
            <HandCoins className="h-3.5 w-3.5 text-primary" />
            Lend
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openAction('borrow')}>
            <HandCoins className="h-3.5 w-3.5" />
            Borrow
          </Button>
          <Button size="sm" variant="primary" onClick={() => openAction('person')}>
            <UserPlus className="h-3.5 w-3.5" />
            Add Person
          </Button>
        </div>
      </PageIntro>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search people"
          placeholder="Search people"
          className="pl-10"
        />
      </div>

      {loading && !hasLoaded ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadPeople} />
      ) : people.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          code="No Contacts"
          title="No people added yet"
          description="Add friends, family, or colleagues to track independent lending, borrowing, and repayments."
          action={
            <Button size="sm" onClick={() => openAction('person')}>
              <UserPlus className="h-3.5 w-3.5" />
              Add First Person
            </Button>
          }
        />
      ) : (
        <div className="record-list">
          {people.map((entry) => (
            <Link
              key={entry.person.id}
              href={`/people/${entry.person.id}`}
              className="contact-row record-link"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 items-center justify-center rounded-none border border-border-strong bg-background font-mono text-xs font-bold text-foreground shrink-0">
                  {entry.person.name.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold truncate">{entry.person.name}</h2>
                  <p className="text-xs text-foreground-secondary truncate mt-1">
                    {entry.person.description ||
                      entry.person.phone ||
                      entry.person.email ||
                      'Personal ledger'}
                  </p>
                </div>
              </div>
              <div className="contact-balances">
                <div className="min-w-0">
                  <p className="text-xs text-foreground-secondary">Receivable</p>
                  <MoneyDisplay
                    paise={entry.outstandingReceivablesPaise}
                    tone={entry.outstandingReceivablesPaise > 0 ? 'info' : 'muted'}
                    className="mt-1 block text-base font-semibold"
                  />
                  {entry.activeLendingCount > 0 && (
                    <p className="mt-0.5 text-xs text-foreground-muted">
                      {entry.activeLendingCount} active
                    </p>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-foreground-secondary">Payable</p>
                  <MoneyDisplay
                    paise={entry.outstandingPayablesPaise}
                    tone={entry.outstandingPayablesPaise > 0 ? 'expense' : 'muted'}
                    className="mt-1 block text-base font-semibold"
                  />
                  {entry.activeBorrowingCount > 0 && (
                    <p className="mt-0.5 text-xs text-foreground-muted">
                      {entry.activeBorrowingCount} active
                    </p>
                  )}
                </div>
              </div>
              <ArrowRight className="contact-arrow h-4 w-4 text-foreground-muted shrink-0" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
