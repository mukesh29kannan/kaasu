'use client';

import * as React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useKaasuTheme } from './use-kaasu-theme';

export function AuthThemeToggle() {
  const { theme, setTheme } = useKaasuTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const cycle = () => {
    const next = theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark';
    setTheme(next);
  };

  return (
    <button
      type="button"
      onClick={cycle}
      aria-label="Toggle theme"
      title={`Theme: ${mounted ? theme : 'dark'}`}
      className="inline-flex h-10 w-10 items-center justify-center rounded-none border border-border-strong bg-surface text-foreground-secondary hover:border-foreground hover:text-foreground transition-colors"
    >
      {mounted && theme === 'light' ? (
        <Sun className="h-4 w-4" />
      ) : mounted && theme === 'system' ? (
        <Monitor className="h-4 w-4" />
      ) : (
        <Moon className="h-4 w-4" />
      )}
    </button>
  );
}
