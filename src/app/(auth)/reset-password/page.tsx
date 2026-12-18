'use client';

import { PasswordInput } from '@/components/ui/password-input';
import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FieldLabel, Input } from '@/components/ui/input';
import { apiFetch } from '@/lib/api/client';

function ResetFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [confirmation, setConfirmation] = React.useState('');
  const [token, setToken] = React.useState(searchParams.get('token') || '');
  const [password, setPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmation) {
      setError('Your passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      toast.success('Password updated and previous sessions revoked.');
      router.push('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
      setLoading(false);
    }
  };

  return (
    <div className="auth-form">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-[1.8rem] font-semibold leading-tight tracking-[-0.035em]">
            Set new password
          </h1>
          <p className="text-sm text-foreground-secondary leading-relaxed">
            All active sessions will be signed out once updated.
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {!searchParams.get('token') && (
            <div>
              <FieldLabel htmlFor="rs-token" requiredMark>
                Recovery Token
              </FieldLabel>
              <Input
                id="rs-token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste recovery token"
                className="font-mono text-xs"
                required
              />
            </div>
          )}
          <div>
            <FieldLabel htmlFor="rs-pass" requiredMark>
              New Password
            </FieldLabel>
            <PasswordInput
              id="rs-pass"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              aria-describedby="password-rules"
              required
            />
            <p
              id="password-rules"
              className="mt-2 text-xs leading-relaxed text-foreground-secondary"
            >
              At least 8 characters, including uppercase, lowercase and a number.
            </p>
          </div>
          <div>
            <FieldLabel htmlFor="rs-confirm" requiredMark>
              Confirm new password
            </FieldLabel>
            <PasswordInput
              id="rs-confirm"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              required
            />
          </div>
          <Button type="submit" loading={loading} size="lg" className="w-full">
            <ShieldCheck className="h-4 w-4" />
            Update Password
          </Button>
        </form>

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

export default function ResetPasswordPage() {
  return (
    <React.Suspense fallback={null}>
      <ResetFormInner />
    </React.Suspense>
  );
}
