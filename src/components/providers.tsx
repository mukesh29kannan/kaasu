'use client';

import { ConfirmProvider } from './providers/confirm-provider';
import * as React from 'react';
import { MotionConfig } from 'motion/react';
import { useKaasuTheme } from './layout/use-kaasu-theme';
import { SessionProvider } from 'next-auth/react';
import { Toaster } from 'sonner';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Loader2 } from 'lucide-react';

function KaasuToaster() {
  const { resolvedTheme } = useKaasuTheme();
  const [isMobile, setIsMobile] = React.useState(false);

  React.useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return (
    <Toaster
      theme={resolvedTheme === 'light' ? 'light' : 'dark'}
      position={isMobile ? 'top-center' : 'bottom-right'}
      visibleToasts={3}
      duration={3600}
      gap={10}
      offset={isMobile ? 16 : 24}
      mobileOffset={{
        top: 'max(env(safe-area-inset-top, 12px), 14px)',
        left: 16,
        right: 16,
      }}
      swipeDirections={isMobile ? ['top', 'right'] : ['right', 'bottom']}
      icons={{
        success: <CheckCircle2 className="h-4 w-4 text-success shrink-0" />,
        error: <AlertCircle className="h-4 w-4 text-danger shrink-0" />,
        warning: <AlertTriangle className="h-4 w-4 text-warning shrink-0" />,
        info: <Info className="h-4 w-4 text-info shrink-0" />,
        loading: <Loader2 className="h-4 w-4 text-primary animate-spin shrink-0" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'kaasu-toast group pointer-events-auto flex w-full items-center gap-3 rounded-none border border-border-strong bg-surface px-3.5 py-3 text-foreground transition-all',
          title: 'text-[12px] font-bold uppercase tracking-[0.1em] text-foreground leading-tight',
          description: 'text-xs font-normal text-foreground-secondary mt-0.5 leading-snug',
          content: 'flex-1 min-w-0',
          icon: 'flex h-7 w-7 shrink-0 items-center justify-center rounded-none border border-border bg-background',
          success: '!border-success/50',
          error: '!border-danger/55',
          warning: '!border-warning/55',
          info: '!border-border-strong',
          actionButton:
            'rounded-none bg-foreground px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-background hover:bg-foreground/90 transition-colors shrink-0',
          cancelButton:
            'rounded-none border border-border bg-background px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-foreground-secondary hover:text-foreground transition-colors shrink-0',
        },
      }}
    />
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Non-blocking PWA registration
      });
    }
  }, []);

  return (
    <SessionProvider>
      <MotionConfig reducedMotion="user">
        <ConfirmProvider>{children}</ConfirmProvider>
        <KaasuToaster />
      </MotionConfig>
    </SessionProvider>
  );
}
