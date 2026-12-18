'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

/**
 * Sharp CRED NeoPOP Sheet (mobile) / Architectural Dialog (desktop)
 */
export function SheetDialogContent({
  className,
  children,
  title,
  subtitle,
  systemTag,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  title: string;
  subtitle?: string;
  systemTag?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-150" />
      <DialogPrimitive.Content
        className={cn(
          'fixed z-50 w-full border border-border-strong bg-surface text-foreground focus:outline-none rounded-none',
          'bottom-0 left-0 right-0 max-h-[92dvh] border-b-0 flex flex-col safe-bottom',
          'sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:border-b sm:max-h-[86vh]',
          'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-4 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=open]:zoom-in-[0.98] duration-150',
          className,
        )}
        {...props}
      >
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-[2px] w-10 bg-border-strong" />
        </div>

        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-divider">
          <div className="min-w-0">
            {systemTag && <p className="cred-kicker mb-1">{systemTag}</p>}
            <DialogPrimitive.Title className="font-editorial text-xl font-bold leading-snug tracking-[-0.02em] text-foreground">
              {title}
            </DialogPrimitive.Title>
            {subtitle ? (
              <DialogPrimitive.Description className="text-xs font-normal leading-relaxed text-foreground-secondary mt-1">
                {subtitle}
              </DialogPrimitive.Description>
            ) : (
              <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close
            aria-label="Close dialog"
            className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-none border border-border bg-background text-foreground-secondary hover:border-foreground hover:text-foreground transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        </div>

        <div className="sheet-body overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 flex-1 min-h-0">
          {children}
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
