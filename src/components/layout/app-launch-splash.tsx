'use client';

import * as React from 'react';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';

/**
 * Seamless native-feeling launch splash for installed iOS/Android Home Screen PWAs.
 * Visibility is controlled pre-paint by ThemeBootstrap via html[data-kaasu-launch]
 * so cold Home Screen opens transition smoothly from the OS startup image into the app.
 */
export function AppLaunchSplash() {
  const { vibe } = useKaasuVibe();
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.kaasuLaunch !== 'active') {
      setDismissed(true);
      return;
    }

    try {
      sessionStorage.setItem('kaasu:launched', '1');
    } catch {
      // Ignore storage failures in restricted contexts.
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const minHoldMs = reducedMotion ? 0 : 460;
    const exitMs = reducedMotion ? 0 : 300;
    const startedAt = performance.now();

    let cancelled = false;
    let exitTimer: ReturnType<typeof setTimeout> | undefined;
    let cleanupTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = () => {
      if (cancelled) return;
      const elapsed = performance.now() - startedAt;
      const waitMs = Math.max(0, minHoldMs - elapsed);
      exitTimer = setTimeout(() => {
        if (cancelled) return;
        root.dataset.kaasuLaunch = 'exiting';
        cleanupTimer = setTimeout(() => {
          if (cancelled) return;
          delete root.dataset.kaasuLaunch;
          setDismissed(true);
        }, exitMs);
      }, waitMs);
    };

    const fontsReady =
      typeof document.fonts?.ready?.then === 'function'
        ? Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 420))])
        : Promise.resolve();

    void fontsReady.then(finish);

    return () => {
      cancelled = true;
      if (exitTimer) clearTimeout(exitTimer);
      if (cleanupTimer) clearTimeout(cleanupTimer);
    };
  }, []);

  if (dismissed) return null;

  return (
    <div
      id="kaasu-launch-splash"
      className="kaasu-launch-splash"
      role="status"
      aria-label="Opening Kaasu"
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
        {vibe === 'tanglish' ? 'KAASU · UNNODA KANAKKU' : 'KAASU · PERSONAL LEDGER'}
      </p>
    </div>
  );
}
