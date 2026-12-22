'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import { motion } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Home,
  Landmark,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Receipt,
  Search,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { KAASU_SPRING } from '@/lib/motion';
import { useQuickActions } from './quick-action-context';
import { CommandPalette } from './command-palette';
import { QuickActionModals } from './quick-action-modals';
import { Dialog, DialogTrigger, SheetDialogContent } from '@/components/ui/dialog';
import { apiFetch, invalidateApiCache } from '@/lib/api/client';

const DESKTOP_NAV = [
  { href: '/home', label: 'Overview', icon: Home },
  { href: '/activity', label: 'Transactions', icon: Receipt },
  { href: '/commitments', label: 'Commitments', icon: CalendarDays },
  { href: '/cards', label: 'Credit Cards', icon: CreditCard },
  { href: '/wealth', label: 'Wealth', icon: BarChart3 },
  { href: '/statement-import', label: 'Import statement', icon: Receipt },
  { href: '/people', label: 'People', icon: Users },
  { href: '/lending', label: 'Lending', icon: ArrowUpRight },
  { href: '/borrowing', label: 'Borrowing', icon: ArrowDownLeft },
  { href: '/loans', label: 'Loans & EMI', icon: Landmark },
  { href: '/insights', label: 'Insights', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV = [
  { href: '/home', label: 'Home', icon: Home },
  { href: '/activity', label: 'Activity', icon: Receipt },
  { href: '/commitments', label: 'Due', icon: CalendarDays },
  { href: '/insights', label: 'Insights', icon: BarChart3 },
];

interface HealthState {
  status: 'online' | 'degraded' | 'checking';
  databaseConnected: boolean;
  sessionActive: boolean;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { setCommandOpen, openAction, themePreference, cycleThemePreference } = useQuickActions();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [health, setHealth] = React.useState<HealthState>({
    status: 'checking',
    databaseConnected: false,
    sessionActive: false,
  });

  React.useEffect(() => {
    setMounted(true);
    let active = true;
    apiFetch<{ status: 'online' | 'degraded'; databaseConnected: boolean; sessionActive: boolean }>(
      '/api/health',
    )
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) {
          setHealth({ status: 'degraded', databaseConnected: false, sessionActive: false });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const isNavActive = (href: string) => {
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const activeRouteLabel = DESKTOP_NAV.find((n) => isNavActive(n.href))?.label || 'Kaasu';

  return (
    <div className="min-h-dvh flex bg-background obsidian-ambient text-foreground">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {/* Desktop Adaptive Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-dvh border-r border-divider bg-surface transition-[width] duration-200 shrink-0',
          collapsed ? 'w-[72px]' : 'w-56',
        )}
      >
        {/* Brand Header — exact h-14 alignment with sticky topbar */}
        <div
          className={cn(
            'flex h-14 items-center border-b border-divider px-3.5',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <Link
            href="/home"
            aria-label="Kaasu home"
            className={collapsed ? 'hidden' : 'flex items-center gap-2.5 min-w-0 group'}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-none bg-foreground font-editorial text-base font-bold text-background transition-transform duration-150 group-hover:scale-[1.03]">
              K.
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="font-editorial text-[18px] font-bold tracking-[-0.02em] text-foreground block leading-none">
                  kaasu.
                </span>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-none border border-transparent text-foreground-muted hover:border-border hover:bg-surface-elevated hover:text-foreground transition-colors"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Search Trigger */}
        {!collapsed && (
          <div className="px-3 pt-3.5 pb-1.5">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Search ledger"
              className="flex w-full items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground-secondary hover:bg-surface-elevated hover:text-foreground transition-colors"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5 text-foreground-muted" />
                <span>Search ledger…</span>
              </span>
              <kbd className="rounded border border-border bg-background-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground-muted">
                ⌘ K
              </kbd>
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'relative flex items-center gap-2.5 rounded-none px-3 py-2 text-[13px] font-semibold transition-colors',
                  collapsed && 'justify-center px-0',
                  active
                    ? 'text-foreground'
                    : 'text-foreground-secondary hover:text-foreground hover:bg-surface-elevated/70',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="desktop-nav-active"
                    transition={KAASU_SPRING.snappy}
                    className="absolute inset-0 rounded-none bg-surface-elevated border border-border"
                  />
                )}
                {active && (
                  <motion.span
                    layoutId="desktop-nav-accent"
                    transition={KAASU_SPRING.snappy}
                    className="absolute left-0 top-0 bottom-0 w-[2px] bg-foreground"
                  />
                )}
                <Icon
                  className={cn(
                    'relative z-10 h-4 w-4 shrink-0 transition-colors',
                    active ? 'text-foreground' : 'text-foreground-muted',
                  )}
                />
                {!collapsed && <span className="relative z-10 flex-1 truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Status + Record CTA */}
        <div className="border-t border-divider p-3 space-y-2.5">
          {!collapsed && (
            <div className="flex items-center justify-between px-1.5 text-[10.5px] font-medium text-foreground-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="relative flex h-2 w-2">
                  {health.status === 'online' && (
                    <span className="absolute inline-flex h-full w-full rounded-full bg-success animate-pulse-ring" />
                  )}
                  <span
                    className={cn(
                      'relative inline-flex h-2 w-2 rounded-full',
                      health.status === 'online'
                        ? 'bg-success'
                        : health.status === 'degraded'
                          ? 'bg-danger'
                          : 'bg-primary',
                    )}
                  />
                </span>
                {health.status === 'checking'
                  ? 'Syncing'
                  : health.databaseConnected
                    ? 'Online'
                    : 'Offline'}
              </span>
              <span className="font-mono text-[10px]">INR · IST</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => openAction('expense')}
            aria-label="New Transaction"
            className="sculpted-button neopop-primary flex w-full items-center justify-center gap-2 rounded-none border border-primary bg-primary px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-primary-foreground hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!collapsed && <span>New Transaction</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header — exact h-14 matching desktop sidebar header */}
        <header className="app-topbar sticky top-0 z-30 flex h-14 items-center justify-between gap-2.5 border-b border-divider px-4 sm:px-6 lg:px-8 safe-top">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/home" className="flex lg:hidden items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-none bg-foreground font-editorial text-sm font-bold text-background">
                K.
              </div>
              <span className="font-editorial text-[18px] font-bold tracking-[-0.02em]">
                kaasu.
              </span>
            </Link>

            <div className="hidden lg:flex items-center gap-2 text-sm">
              <span className="cred-kicker">{activeRouteLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command palette"
              className={cn(
                'inline-flex h-10 sm:h-9 items-center gap-2 rounded-full border border-transparent bg-transparent px-3 text-xs font-medium text-foreground-secondary hover:bg-surface-elevated hover:text-foreground transition-colors',
                !collapsed && 'lg:hidden',
              )}
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden lg:inline font-mono text-[10px] text-foreground-muted">
                ⌘ K
              </kbd>
            </button>

            <button
              type="button"
              onClick={cycleThemePreference}
              aria-label="Toggle theme"
              title={`Theme: ${mounted ? themePreference : 'system'}`}
              className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-transparent bg-transparent text-foreground-secondary hover:bg-surface-elevated hover:text-foreground transition-colors"
            >
              {mounted && themePreference === 'light' ? (
                <Sun className="h-4 w-4" />
              ) : mounted && themePreference === 'system' ? (
                <Monitor className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <Link
              href="/cards"
              aria-label="Credit Cards"
              title="Credit Cards"
              className="inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-none border border-transparent bg-transparent text-foreground-secondary hover:bg-surface-elevated hover:text-foreground transition-colors"
            >
              <CreditCard className="h-4 w-4" />
            </Link>

            <Link
              href="/loans"
              aria-label="Loans & EMI"
              title="Loans & EMI"
              className="hidden min-[375px]:inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-none border border-transparent bg-transparent text-foreground-secondary hover:bg-surface-elevated hover:text-foreground transition-colors"
            >
              <Landmark className="h-4 w-4" />
            </Link>

            <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
              <DialogTrigger asChild>
                <button
                  type="button"
                  aria-label="Account menu"
                  className="touch-target sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 flex items-center justify-center rounded-none border border-border-strong bg-surface font-mono text-xs font-bold text-foreground hover:border-foreground hover:bg-surface-elevated transition-colors"
                >
                  {(session?.user?.name?.[0] || 'U').toUpperCase()}
                </button>
              </DialogTrigger>
              <SheetDialogContent
                title="Your workspace"
                subtitle={session?.user?.email || 'Your personal money book'}
                systemTag={session?.user?.name || 'Kaasu'}
              >
                <nav aria-label="All pages" className="divide-y divide-divider">
                  {DESKTOP_NAV.map((item) => {
                    const Icon = item.icon;
                    const active = isNavActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setMenuOpen(false)}
                        className="menu-tile flex min-h-12 items-center gap-3 px-3 py-3 text-sm font-medium hover:bg-surface-elevated"
                      >
                        <Icon className="h-4 w-4 text-primary" />
                        <span className="flex-1">{item.label}</span>
                        <ChevronRight className="h-4 w-4 text-foreground-muted" />
                      </Link>
                    );
                  })}
                </nav>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    invalidateApiCache();
                    signOut({ callbackUrl: '/login' });
                  }}
                  className="mt-5 flex w-full items-center gap-2 rounded-lg px-3 py-3 text-sm font-medium text-danger hover:bg-danger/10 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </SheetDialogContent>
            </Dialog>
          </div>
        </header>

        {/* Stable Main Container — Zero SSR opacity-0 flash or full-tree remount jitter */}
        <main
          id="main-content"
          tabIndex={-1}
          className="app-content flex-1 py-6 pb-24 lg:pb-12 max-w-6xl w-full mx-auto"
        >
          {children}
        </main>

        {/* Mobile Native-Feel Fixed Bottom Navigation */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-divider safe-bottom"
        >
          <div className="mx-auto max-w-md grid grid-cols-5 items-center px-2 pt-1 pb-1">
            {MOBILE_NAV.slice(0, 2).map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[46px] text-[11px] font-medium transition-colors',
                    active ? 'text-primary font-semibold' : 'text-foreground-muted',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-bar"
                      transition={KAASU_SPRING.snappy}
                      className="absolute top-0 h-[2px] w-6 rounded-full bg-primary"
                    />
                  )}
                  <Icon
                    className={cn('h-[19px] w-[19px]', active && 'text-primary stroke-[2.2]')}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            {/* Center Tactile CRED NeoPOP Quick Add Button */}
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={() => openAction('expense')}
                aria-label="Quick add transaction"
                className="sculpted-button neopop-primary flex h-11 w-11 items-center justify-center rounded-none border border-primary bg-primary text-primary-foreground"
              >
                <Plus className="h-5 w-5 stroke-[2.3]" />
              </button>
            </div>

            {MOBILE_NAV.slice(2).map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[46px] text-[11px] font-medium transition-colors',
                    active ? 'text-primary font-semibold' : 'text-foreground-muted',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-bar"
                      transition={KAASU_SPRING.snappy}
                      className="absolute top-0 h-[2px] w-6 rounded-full bg-primary"
                    />
                  )}
                  <Icon
                    className={cn('h-[19px] w-[19px]', active && 'text-primary stroke-[2.2]')}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>

      <CommandPalette />
      <QuickActionModals />
    </div>
  );
}
