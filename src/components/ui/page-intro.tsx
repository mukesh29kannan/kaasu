import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils/cn';
/** A consistent editorial opening across every ledger screen. */
export function PageIntro({ children, className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      {...props}
      className={cn(
        'page-intro relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      {children}
    </section>
  );
}
