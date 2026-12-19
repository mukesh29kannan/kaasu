export default function RootLoading() {
  return (
    <main
      role="status"
      aria-label="Loading Kaasu"
      className="min-h-dvh flex flex-col items-center justify-between px-6 py-14 bg-background text-foreground safe-top safe-bottom"
    >
      <div aria-hidden="true" />
      <div className="flex flex-col items-center gap-6">
        <div className="kaasu-launch-frame">
          <div className="kaasu-launch-monogram">K.</div>
        </div>
        <span className="font-editorial text-[1.85rem] font-bold leading-none tracking-[-0.025em] text-foreground">
          kaasu.
        </span>
        <div className="kaasu-launch-track" aria-hidden="true">
          <div className="kaasu-launch-bar" />
        </div>
      </div>
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.26em] text-foreground-muted">
        KAASU · PERSONAL LEDGER
      </p>
    </main>
  );
}
