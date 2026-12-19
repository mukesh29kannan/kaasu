'use client';

import { currentPreference, useKaasuTheme } from './use-kaasu-theme';
import { toast } from 'sonner';
import * as React from 'react';
import { apiFetch, invalidateApiCache } from '@/lib/api/client';
import type { ThemePreference } from '@/types/finance';
import type { UserSettingsDTO } from '@/services/settings.service';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;

export type QuickActionKind =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'adjustment'
  | 'person'
  | 'lend'
  | 'borrow'
  | 'repayment'
  | 'loan'
  | 'account'
  | 'credit_card'
  | 'card_bill'
  | null;

export interface ActionSelection {
  accountId?: string;
  cardId?: string;
  personId?: string;
  obligationId?: string;
}

const VALID_THEMES: ReadonlySet<string> = new Set(['light', 'dark', 'system']);

function isThemePreference(value: string | undefined): value is ThemePreference {
  return typeof value === 'string' && VALID_THEMES.has(value);
}

interface QuickActionContextValue {
  activeAction: QuickActionKind;
  actionSelection: ActionSelection;
  openAction: (kind: QuickActionKind, selection?: ActionSelection) => void;
  closeAction: () => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  refreshCounter: number;
  triggerRefresh: () => void;
  showPaise: boolean;
  setShowPaise: (show: boolean) => void;
  themePreference: ThemePreference;
  applyThemePreference: (next: ThemePreference, options?: { persist?: boolean }) => void;
  savePreferences: (
    settings: Record<string, unknown> & { theme: ThemePreference },
  ) => Promise<UserSettingsDTO>;
  cycleThemePreference: () => void;
}

const QuickActionContext = React.createContext<QuickActionContextValue | null>(null);
const PaisePreferenceContext = React.createContext(true);

export function QuickActionProvider({
  children,
  initialTheme,
  initialShowPaise = true,
}: {
  children: React.ReactNode;
  initialTheme?: ThemePreference;
  initialShowPaise?: boolean;
}) {
  const { theme, resolvedTheme, setTheme } = useKaasuTheme();
  const [actionSelection, setActionSelection] = React.useState<ActionSelection>({});
  const [activeAction, setActiveAction] = React.useState<QuickActionKind>(null);
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [refreshCounter, setRefreshCounter] = React.useState(0);
  const [showPaise, setShowPaise] = React.useState(initialShowPaise);

  const initialResolved: ThemePreference = isThemePreference(initialTheme)
    ? initialTheme
    : isThemePreference(theme)
      ? theme
      : 'dark';

  const themePreference = resolvedTheme ? theme : initialResolved;
  const userMutatedThemeRef = React.useRef(false);
  const themeRevision = React.useRef(0);
  const themeWriteQueueRef = React.useRef(Promise.resolve());

  const enqueueSettings = React.useCallback((body: Record<string, unknown>) => {
    const request = themeWriteQueueRef.current.then(() =>
      apiFetch<UserSettingsDTO>('/api/settings', { method: 'PATCH', body: JSON.stringify(body) }),
    );
    // A failed write must not prevent subsequent choices being persisted.
    themeWriteQueueRef.current = request.then(
      () => undefined,
      () => undefined,
    );
    return request;
  }, []);

  // Synchronize server-loaded database theme before first paint without racing manual toggles.
  useIsomorphicLayoutEffect(() => {
    if (userMutatedThemeRef.current) return;
    if (isThemePreference(initialTheme)) {
      setTheme(initialTheme);
      return;
    }

    let active = true;
    apiFetch<{ showPaise?: boolean; theme?: string }>('/api/settings')
      .then((s) => {
        if (!active) return;
        if (!userMutatedThemeRef.current && isThemePreference(s.theme)) {
          setTheme(s.theme);
        }
        if (typeof s.showPaise === 'boolean') {
          setShowPaise(s.showPaise);
        }
      })
      .catch(() => {
        // Keep safe defaults
      });
    return () => {
      active = false;
    };
  }, [initialTheme, setTheme]);

  const applyThemePreference = React.useCallback(
    (next: ThemePreference, options: { persist?: boolean } = {}) => {
      userMutatedThemeRef.current = true;
      themeRevision.current++;
      setTheme(next);

      if (options.persist) {
        void enqueueSettings({ theme: next }).catch(() => {
          toast.error('Appearance changed on this device, but could not be synced.');
        });
      }
    },
    [setTheme, enqueueSettings],
  );

  const savePreferences = React.useCallback(
    async (settings: Record<string, unknown> & { theme: ThemePreference }) => {
      const revision = ++themeRevision.current;
      userMutatedThemeRef.current = true;
      const saved = await enqueueSettings(settings);
      // Do not revert a newer manual toggle while the form request was pending.
      if (revision === themeRevision.current) applyThemePreference(saved.theme);
      return saved;
    },
    [applyThemePreference, enqueueSettings],
  );

  const cycleThemePreference = React.useCallback(() => {
    const current = currentPreference();
    const next: ThemePreference =
      current === 'dark' ? 'light' : current === 'light' ? 'system' : 'dark';
    applyThemePreference(next, { persist: true });
  }, [applyThemePreference]);

  const openAction = React.useCallback((kind: QuickActionKind, selection: ActionSelection = {}) => {
    setActionSelection(selection);
    setCommandOpen(false);
    setActiveAction(kind);
  }, []);

  const closeAction = React.useCallback(() => {
    setActiveAction(null);
  }, []);

  const triggerRefresh = React.useCallback(() => {
    invalidateApiCache();
    setRefreshCounter((c) => c + 1);
  }, []);

  return (
    <QuickActionContext.Provider
      value={{
        activeAction,
        actionSelection,
        openAction,
        closeAction,
        commandOpen,
        setCommandOpen,
        refreshCounter,
        triggerRefresh,
        showPaise,
        setShowPaise,
        themePreference,
        applyThemePreference,
        savePreferences,
        cycleThemePreference,
      }}
    >
      <PaisePreferenceContext.Provider value={showPaise}>
        {children}
      </PaisePreferenceContext.Provider>
    </QuickActionContext.Provider>
  );
}

export function useQuickActions() {
  const ctx = React.useContext(QuickActionContext);
  if (!ctx) {
    throw new Error('useQuickActions must be used inside QuickActionProvider');
  }
  return ctx;
}

/**
 * Safely reads the user's showPaise preference (defaults to true outside dashboard provider).
 */
export function useShowPaisePreference(): boolean {
  return React.useContext(PaisePreferenceContext);
}
