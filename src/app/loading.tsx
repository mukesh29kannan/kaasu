import { BrandSpinner } from '@/components/ui/states';

export default function RootLoading() {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-3.5 px-6 bg-background text-foreground">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10">
        <BrandSpinner size="md" />
      </div>
      <p className="text-xs font-medium text-foreground-secondary">Loading Kaasu…</p>
    </main>
  );
}
