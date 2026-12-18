import type { ReactNode } from 'react';
import Link from 'next/link';
export function StatusScreen({
  eyebrow,
  title,
  description,
  icon,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-8 px-5 py-10 safe-top safe-bottom">
      <Link href="/home" className="text-xl font-bold tracking-tight text-primary">
        kaasu.
      </Link>
      <section className="relative w-full max-w-md px-5 py-6 text-center">
        <div
          aria-hidden="true"
          className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-background-secondary text-primary"
        >
          {icon}
        </div>
        <p className="sr-only">{eyebrow}</p>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] mb-2.5">{title}</h1>
        <p className="text-sm leading-relaxed text-foreground-secondary">{description}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">{children}</div>
      </section>
    </main>
  );
}
