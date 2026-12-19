'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { FieldLabel, Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { LoadingPanel } from '@/components/ui/states';
import { SwipeButton } from '@/components/animata/swipe-button';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { copy } = useKaasuVibe();
  const requestedCallback = searchParams.get('callbackUrl') || '/home';
  const callbackUrl =
    requestedCallback.startsWith('/') &&
    !requestedCallback.startsWith('//') &&
    !requestedCallback.includes('\\')
      ? requestedCallback
      : '/home';

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [rememberMe, setRememberMe] = React.useState(true);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [granted, setGranted] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }

    setLoading(true);
    try {
      const res = await signIn('credentials', {
        email: email.trim().toLowerCase(),
        password,
        rememberMe: String(rememberMe),
        redirect: false,
      });

      if (!res || res.error) {
        setError('Invalid email or password. Please verify your credentials.');
        setLoading(false);
        return;
      }

      setGranted(true);
      toast.success(copy.toasts.loginSuccess);
      router.push(callbackUrl);
      router.refresh();
    } catch {
      setError('Authentication service unreachable. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="auth-form">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <p className="cred-kicker">MEMBER ACCESS</p>
          <h1 className="font-editorial text-[1.95rem] font-bold leading-tight tracking-[-0.03em] text-foreground">
            Sign in to Kaasu
          </h1>
          <p className="text-xs text-foreground-secondary leading-relaxed">
            {copy.auth.loginSubtitle}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-3 text-xs text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {granted && (
          <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-3 text-xs text-success">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Identity verified. Entering KAASU…</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <FieldLabel htmlFor="login-email" requiredMark>
              Email Address
            </FieldLabel>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="login-password"
                className="text-xs font-medium text-foreground-secondary"
              >
                Password <span className="text-primary">*</span>
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-primary hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-foreground-secondary cursor-pointer select-none pt-0.5">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-border bg-surface accent-primary"
            />
            <span>Keep me signed in on this device</span>
          </label>

          <SwipeButton type="submit" loading={loading} tone="ivory" className="w-full">
            {granted ? 'Entering KAASU…' : 'Continue'}
          </SwipeButton>
        </form>

        <div className="pt-2 text-center text-sm text-foreground-secondary">
          New to KAASU?{' '}
          <Link
            href="/register"
            className="font-semibold text-foreground hover:text-primary transition-colors"
          >
            Create an account
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense fallback={<LoadingPanel label="Loading sign-in…" />}>
      <LoginFormInner />
    </React.Suspense>
  );
}
