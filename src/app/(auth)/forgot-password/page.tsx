'use client';

import * as React from 'react';
import Link from 'next/link';
import { KeyRound, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FieldLabel, Input } from '@/components/ui/input';
import { apiFetch } from '@/lib/api/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<{
    message: string;
    devResetToken?: string;
  } | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string; devResetToken?: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email }),
        },
      );
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-form">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-[1.8rem] font-semibold leading-tight tracking-[-0.035em]">
            Reset your password
          </h1>
          <p className="text-sm text-foreground-secondary leading-relaxed">
            We’ll email you a private link to choose a new password.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
          >
            {error}
          </div>
        )}

        {result ? (
          <div className="space-y-3 rounded-xl border border-success/25 bg-success/10 p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-success">
              <CheckCircle2 className="h-4 w-4" />
              <span>Recovery request processed</span>
            </div>
            <p className="text-foreground-secondary leading-relaxed">{result.message}</p>
            {result.devResetToken && (
              <div className="mt-2 rounded-xl border border-border bg-background-secondary p-3 font-mono text-[11px] break-all">
                <p className="text-foreground-muted mb-1">Development Reset Token</p>
                <p className="text-primary">{result.devResetToken}</p>
                <Link
                  href={`/reset-password?token=${encodeURIComponent(result.devResetToken)}`}
                  className="mt-2 inline-block text-foreground underline"
                >
                  Continue to reset password →
                </Link>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="fp-email" requiredMark>
                Email Address
              </FieldLabel>
              <Input
                id="fp-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <Button type="submit" loading={loading} size="lg" className="w-full">
              <KeyRound className="h-4 w-4" />
              Send reset link
            </Button>
          </form>
        )}

        <div className="pt-2 text-center text-sm">
          <Link
            href="/login"
            className="text-foreground-secondary hover:text-primary transition-colors"
          >
            ← Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
