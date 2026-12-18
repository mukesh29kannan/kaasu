import Link from 'next/link';
import { AuthThemeToggle } from '@/components/layout/auth-theme-toggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-shell min-h-dvh flex flex-col bg-background text-foreground safe-top safe-bottom">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4 sm:px-10 lg:py-6 border-b border-divider">
        <Link
          className="inline-flex items-center gap-3 font-editorial text-xl font-bold tracking-[-0.02em]"
          href="/login"
          aria-label="Kaasu sign in"
        >
          <span className="grid h-8 w-8 place-items-center rounded-none bg-foreground font-editorial text-base font-bold text-background">
            K.
          </span>
          <span>kaasu.</span>
        </Link>
        <AuthThemeToggle />
      </header>
      <main className="auth-main mx-auto grid w-full max-w-6xl flex-1 px-6 sm:px-10 lg:grid-cols-2 lg:items-center">
        <section
          aria-label="About Kaasu"
          className="auth-brand hidden lg:flex flex-col justify-center pr-16"
        >
          <p className="cred-kicker mb-5">PRIVATE LEDGER · INR · IST</p>
          <h2 className="font-editorial max-w-[440px] text-[clamp(2.5rem,4.2vw,3.85rem)] leading-[1.04] tracking-[-0.03em] font-bold">
            Know where every rupee goes.
          </h2>
          <p className="mt-5 max-w-[360px] text-sm leading-relaxed text-foreground-secondary">
            Accounts, cash flow, loans, and personal obligations — rendered in exact paise precision
            without mixing what you owe with what you’re owed.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 border border-border-strong bg-surface px-3 py-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] text-foreground">
              <span className="h-1.5 w-1.5 bg-foreground" /> EXACT PAISE ACCOUNTING
            </span>
            <span className="inline-flex items-center gap-2 border border-border px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-foreground-muted">
              ZERO NOISE
            </span>
          </div>
        </section>
        <section className="auth-form-column mx-auto w-full max-w-[400px] lg:pl-0">
          {children}
        </section>
      </main>
    </div>
  );
}
