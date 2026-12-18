import * as React from 'react';
import { AlertTriangle, RefreshCw, Inbox } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from './button';

export function BrandSpinner({
  size = 'md',
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const dim =
    size === 'sm'
      ? 'h-4 w-4 border-[1.75px]'
      : size === 'lg'
        ? 'h-8 w-8 border-2'
        : 'h-5 w-5 border-2';
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn(
        'inline-block rounded-full border-border-strong border-t-foreground animate-spin shrink-0',
        dim,
        className,
      )}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('kaasu-shimmer rounded-none border border-border/40', className)}
    />
  );
}

export function LoadingPanel({
  label = 'Loading…',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'luxury-card flex flex-col items-center justify-center gap-3 rounded-none border border-border px-6 py-10 text-center',
        className,
      )}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-none bg-background border border-border-strong">
        <BrandSpinner size="md" />
      </div>
      <p className="cred-kicker">{label}</p>
    </div>
  );
}

export function HeroTreeSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6" aria-busy="true" aria-label="Loading overview">
      <div className="flex items-baseline justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-24" />
      </div>
      <div className="grove">
        <div className="vault-grid">
          <div className="space-y-3">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-12 w-56" />
            <Skeleton className="h-9 w-44" />
          </div>
          <div className="vault-aside">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
        <div className="grove-month">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-20" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-20" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-20" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <ListSkeleton rows={4} />
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="luxury-card rounded-none border border-border p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-5 w-5" />
      </div>
      <Skeleton className="h-7 w-36" />
      <Skeleton className="h-3 w-28" />
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="luxury-card divide-y divide-divider rounded-none border border-border">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9" />
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-28 sm:w-40" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <Skeleton className="h-4 w-16 sm:w-20" />
        </div>
      ))}
    </div>
  );
}

export interface EmptyStateProps {
  icon?: React.ReactNode;
  code?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  code = 'Empty',
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center empty-art rounded-none border border-divider bg-surface px-5 py-10',
        className,
      )}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-none border border-border-strong bg-background text-foreground">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <span className="sr-only">{code}</span>
      <h4 className="font-editorial text-lg font-bold leading-snug text-foreground">{title}</h4>
      <p className="mt-1.5 max-w-sm text-xs text-foreground-secondary leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load view',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center text-center rounded-none border border-danger/40 bg-danger/5 px-6 py-10"
    >
      <AlertTriangle className="h-5 w-5 text-danger mb-2.5" />
      <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] text-danger mb-1">
        Error
      </span>
      <h4 className="font-editorial text-lg font-bold leading-snug text-foreground">{title}</h4>
      <p className="mt-1 max-w-md text-xs text-foreground-secondary leading-relaxed">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-5">
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      )}
    </div>
  );
}
