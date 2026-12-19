'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Tag, X } from 'lucide-react';
import { Command } from 'cmdk';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  CreditCard,
  HandCoins,
  Home,
  Landmark,
  Receipt,
  Search,
  Settings,
  UserPlus,
  Users,
  Wallet,
  SlidersHorizontal,
} from 'lucide-react';
import { useQuickActions } from './quick-action-context';
import { apiFetch } from '@/lib/api/client';
import { formatPaise } from '@/lib/money/paise';
import type { GlobalSearchResults } from '@/services/search.service';

const QueryContext = React.createContext('');

export function CommandPalette() {
  const router = useRouter();
  const { commandOpen, setCommandOpen, openAction } = useQuickActions();
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<GlobalSearchResults | null>(null);
  const [searching, setSearching] = React.useState(false);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(!commandOpen);
      } else if (e.key === 'Escape' && commandOpen) {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, setCommandOpen]);

  React.useEffect(() => {
    if (!commandOpen) {
      setQuery('');
      setResults(null);
      setSearching(false);
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }

    setResults(null);
    setSearching(true);
    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await apiFetch<GlobalSearchResults>(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
        );
        if (active) setResults(data);
      } catch {
        if (active) setResults(null);
      } finally {
        if (active) setSearching(false);
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, commandOpen]);

  if (!commandOpen) return null;

  const navigate = (href: string) => {
    setCommandOpen(false);
    router.push(href);
  };

  const groupHeadingClass =
    '[&:has([cmdk-group-items]:empty)]:hidden [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.18em] [&_[cmdk-group-heading]]:text-foreground-muted';

  return (
    <DialogPrimitive.Root open={commandOpen} onOpenChange={setCommandOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70" />
        <DialogPrimitive.Content className="command-dialog fixed z-50 left-4 right-4 top-[max(1rem,env(safe-area-inset-top))] sm:top-[12vh] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full max-w-xl overflow-hidden rounded-none border border-border-strong bg-surface shadow-2xl">
          <DialogPrimitive.Title className="sr-only">Search your ledger</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Find transactions, people, loans, or choose a quick action.
          </DialogPrimitive.Description>
          <QueryContext.Provider value={query}>
            <Command shouldFilter={false} className="w-full">
              <div className="flex items-center gap-3 border-b border-divider px-4 py-3.5">
                <Search className="h-4 w-4 text-foreground-secondary shrink-0" />
                <Command.Input
                  aria-label="Search ledger"
                  value={query}
                  onValueChange={setQuery}
                  autoFocus
                  placeholder="Search your ledger"
                  className="min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-foreground-muted focus:outline-none"
                />
                <kbd className="hidden sm:inline-flex shrink-0 whitespace-nowrap items-center rounded-md border border-border bg-background-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground-muted">
                  ESC
                </kbd>
                <DialogPrimitive.Close
                  aria-label="Close search"
                  className="touch-target sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 flex shrink-0 items-center justify-center rounded-lg text-foreground-secondary hover:bg-surface-elevated hover:text-foreground transition-colors"
                >
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              </div>

              <Command.List className="max-h-[min(60dvh,480px)] overflow-y-auto p-2 text-sm">
                <Command.Empty className="py-10 text-center text-xs text-foreground-muted">
                  {searching ? 'Searching ledger…' : 'No matching commands or records'}
                </Command.Empty>

                <Command.Group heading="Quick Actions" className={groupHeadingClass}>
                  <CommandItem
                    onSelect={() => openAction('expense')}
                    icon={ArrowUpRight}
                    label="Add expense"
                    hint="Outflow"
                  />
                  <CommandItem
                    onSelect={() => openAction('income')}
                    icon={ArrowDownLeft}
                    label="Add income"
                    hint="Inflow"
                  />
                  <CommandItem
                    onSelect={() => openAction('transfer')}
                    icon={ArrowLeftRight}
                    label="Transfer between accounts"
                    hint="Internal"
                  />
                  <CommandItem
                    onSelect={() => openAction('adjustment')}
                    icon={SlidersHorizontal}
                    label="Adjust balance"
                    hint="Correction"
                  />
                  <CommandItem
                    onSelect={() => openAction('person')}
                    icon={UserPlus}
                    label="Add person"
                    hint="Ledger"
                  />
                  <CommandItem
                    onSelect={() => openAction('lend')}
                    icon={HandCoins}
                    label="Lend money"
                    hint="Receivable"
                  />
                  <CommandItem
                    onSelect={() => openAction('borrow')}
                    icon={HandCoins}
                    label="Borrow money"
                    hint="Payable"
                  />
                  <CommandItem
                    onSelect={() => openAction('repayment')}
                    icon={Receipt}
                    label="Record repayment"
                    hint="Settle"
                  />
                  <CommandItem
                    onSelect={() => openAction('loan')}
                    icon={Landmark}
                    label="Add loan"
                    hint="EMI"
                  />
                  <CommandItem
                    onSelect={() => openAction('credit_card')}
                    icon={CreditCard}
                    label="Add credit card"
                    hint="Card"
                  />
                  <CommandItem
                    onSelect={() => openAction('card_bill')}
                    icon={CreditCard}
                    label="Pay credit card bill"
                    hint="Bill"
                  />
                  <CommandItem
                    onSelect={() => openAction('account')}
                    icon={Wallet}
                    label="Add account"
                    hint="Bank / UPI"
                  />
                </Command.Group>

                <Command.Group heading="Navigate" className={`mt-1.5 ${groupHeadingClass}`}>
                  <CommandItem
                    onSelect={() => navigate('/home')}
                    icon={Home}
                    label="Overview"
                    hint="/home"
                  />
                  <CommandItem
                    onSelect={() => navigate('/activity')}
                    icon={Receipt}
                    label="Transactions"
                    hint="/activity"
                  />
                  <CommandItem
                    onSelect={() => navigate('/cards')}
                    icon={CreditCard}
                    label="Credit Cards"
                    hint="/cards"
                  />
                  <CommandItem
                    onSelect={() => navigate('/people')}
                    icon={Users}
                    label="People"
                    hint="/people"
                  />
                  <CommandItem
                    onSelect={() => navigate('/lending')}
                    icon={HandCoins}
                    label="Lending & Borrowing"
                    hint="/lending"
                  />
                  <CommandItem
                    onSelect={() => navigate('/loans')}
                    icon={Landmark}
                    label="Loans & EMI"
                    hint="/loans"
                  />
                  <CommandItem
                    onSelect={() => navigate('/insights')}
                    icon={BarChart3}
                    label="Insights & Analytics"
                    hint="/insights"
                  />
                  <CommandItem
                    onSelect={() => navigate('/settings')}
                    icon={Settings}
                    label="Settings & Exports"
                    hint="/settings"
                  />
                </Command.Group>

                {results && results.people.length > 0 && (
                  <Command.Group heading="People" className={`mt-1.5 ${groupHeadingClass}`}>
                    {results.people.map((p) => (
                      <CommandItem
                        key={p.id}
                        keywords={[query]}
                        onSelect={() => navigate(`/people/${p.id}`)}
                        icon={Users}
                        label={p.name}
                        hint={p.description || 'Person'}
                      />
                    ))}
                  </Command.Group>
                )}

                {results && results.loans.length > 0 && (
                  <Command.Group heading="Loans" className={`mt-1.5 ${groupHeadingClass}`}>
                    {results.loans.map((l) => (
                      <CommandItem
                        key={l.id}
                        keywords={[query]}
                        onSelect={() => navigate(`/loans/${l.id}`)}
                        icon={Landmark}
                        label={l.name}
                        hint={l.lender}
                      />
                    ))}
                  </Command.Group>
                )}

                {results && results.transactions.length > 0 && (
                  <Command.Group heading="Transactions" className={`mt-1.5 ${groupHeadingClass}`}>
                    {results.transactions.map((t) => (
                      <CommandItem
                        key={t.id}
                        keywords={[query]}
                        onSelect={() =>
                          navigate(`/activity?search=${encodeURIComponent(t.description)}`)
                        }
                        icon={Receipt}
                        label={t.description}
                        hint={formatPaise(t.amountPaise)}
                      />
                    ))}
                  </Command.Group>
                )}
                {results && results.categories.length > 0 && (
                  <Command.Group heading="Categories" className={groupHeadingClass}>
                    {results.categories.map((category) => (
                      <CommandItem
                        key={category.id}
                        keywords={[query]}
                        icon={Tag}
                        label={category.name}
                        hint={category.kind}
                        onSelect={() => navigate(`/activity?categoryId=${category.id}`)}
                      />
                    ))}
                  </Command.Group>
                )}
              </Command.List>

              <div className="hidden sm:flex items-center justify-end gap-4 border-t border-divider px-4 py-2 text-xs text-foreground-muted">
                <span>↑ ↓ Navigate</span>
                <span>Enter to select</span>
              </div>
            </Command>
          </QueryContext.Provider>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function CommandItem({
  onSelect,
  icon: Icon,
  label,
  hint,
  keywords,
}: {
  onSelect: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint?: string;
  keywords?: string[];
}) {
  const query = React.useContext(QueryContext).trim().toLowerCase();
  const searchable = `${label} ${hint || ''}`.toLowerCase();
  if (!keywords && query && !query.split(/\s+/).every((word) => searchable.includes(word)))
    return null;
  return (
    <Command.Item
      keywords={keywords}
      onSelect={onSelect}
      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm text-foreground aria-selected:bg-surface-elevated aria-selected:text-foreground transition-colors"
    >
      <span className="flex items-center gap-2.5 truncate">
        <Icon className="h-4 w-4 text-foreground-secondary shrink-0" />
        <span className="truncate font-medium">{label}</span>
      </span>
      {hint && !hint.startsWith('/') && (
        <span className="text-xs text-foreground-muted truncate max-w-[40%]">{hint}</span>
      )}
    </Command.Item>
  );
}
