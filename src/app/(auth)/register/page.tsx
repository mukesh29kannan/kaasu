'use client';

import { PasswordInput } from '@/components/ui/password-input';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { FieldLabel, Input } from '@/components/ui/input';
import { SwipeButton } from '@/components/animata/swipe-button';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';
import { apiFetch } from '@/lib/api/client';

export default function RegisterPage() {
  const router = useRouter();
  const { copy } = useKaasuVibe();
  const [confirmation, setConfirmation] = React.useState('');
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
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
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
        }),
      });

      const res = await signIn('credentials', {
        email: email.trim().toLowerCase(),
        password,
        rememberMe: 'true',
        redirect: false,
      });

      if (!res || res.error) {
        toast.success('Account created! Please sign in.');
        router.push('/login');
        return;
      }

      toast.success(copy.toasts.registerSuccess);
      router.push('/home');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
      setLoading(false);
    }
  };

  return (
    <div className="auth-form">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-[1.8rem] font-semibold leading-tight tracking-[-0.035em] text-foreground">
            Create your account
          </h1>
          <p className="text-sm text-foreground-secondary leading-relaxed">
            {copy.auth.registerSubtitle}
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <FieldLabel htmlFor="reg-name" requiredMark>
              Full Name
            </FieldLabel>
            <Input
              id="reg-name"
              autoComplete="name"
              placeholder="Your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div>
            <FieldLabel htmlFor="reg-email" requiredMark>
              Email Address
            </FieldLabel>
            <Input
              id="reg-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <FieldLabel htmlFor="reg-password" requiredMark>
              Password
            </FieldLabel>
            <PasswordInput
              id="reg-password"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
            <FieldLabel htmlFor="reg-confirm" requiredMark>
              Confirm password
            </FieldLabel>
            <PasswordInput
              id="reg-confirm"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              required
            />
          </div>
          <SwipeButton type="submit" loading={loading} tone="ivory" className="w-full">
            Create Account
          </SwipeButton>
        </form>

        <div className="pt-2 text-center text-sm text-foreground-secondary">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-semibold text-foreground hover:text-primary transition-colors"
          >
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
