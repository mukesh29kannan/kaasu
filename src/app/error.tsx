'use client';

import * as React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-[65vh] flex items-center justify-center px-4">
      <div className="luxury-card w-full max-w-md rounded-2xl border border-danger/30 p-8 text-center space-y-4">
        <AlertTriangle className="mx-auto h-6 w-6 text-danger" />
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-danger">
          UNEXPECTED ERROR
        </p>
        <h2 className="text-lg font-bold leading-tight tracking-[-0.02em]">
          Something interrupted this view
        </h2>
        <p className="text-xs text-foreground-secondary leading-relaxed">
          We couldn’t finish loading this view. Try again in a moment. Your saved records are
          unchanged.
        </p>
        {error.digest && <p className="text-xs text-foreground-muted">Reference: {error.digest}</p>}
        <Button size="sm" variant="secondary" onClick={reset}>
          <RefreshCw className="h-3.5 w-3.5" />
          Try Again
        </Button>
      </div>
    </div>
  );
}
