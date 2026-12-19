import * as React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import {
  apiFetch,
  initApiClient,
  setAuthToken,
  setUnauthorizedHandler,
} from '@/lib/api';
import { getKaasuCopy, type KaasuVibe } from '@/lib/tanglish';
import { DARK_COLORS, LIGHT_COLORS, type KaasuColors, type ResolvedTheme } from '@/theme/tokens';
import type { AuthUser, UserSettingsDTO } from '@/types/finance';

export type ModalKind =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'adjustment'
  | 'account'
  | 'credit_card'
  | 'card_bill'
  | 'person'
  | 'lend'
  | 'borrow'
  | 'repayment'
  | 'loan'
  | null;

export interface ModalSelection {
  accountId?: string;
  cardId?: string;
  personId?: string;
  obligationId?: string;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'default' | 'success' | 'danger';
}

interface AppContextValue {
  user: AuthUser | null;
  initializing: boolean;
  theme: ResolvedTheme;
  colors: KaasuColors;
  setTheme: (mode: ResolvedTheme) => void;
  toggleTheme: () => void;
  vibe: KaasuVibe;
  setVibe: (next: KaasuVibe) => void;
  copy: ReturnType<typeof getKaasuCopy>;
  showPaise: boolean;
  setShowPaise: (val: boolean) => void;
  refreshCounter: number;
  triggerRefresh: () => void;
  activeModal: ModalKind;
  modalSelection: ModalSelection;
  openModal: (kind: ModalKind, selection?: ModalSelection) => void;
  closeModal: () => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'default' | 'success' | 'danger') => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateUserName: (name: string) => void;
}

const THEME_STORAGE_KEY = 'kaasu_theme_mode';
const VIBE_STORAGE_KEY = 'kaasu_vibe_mode';

const AppContext = React.createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<AuthUser | null>(null);
  const [initializing, setInitializing] = React.useState(true);
  const [theme, setThemeState] = React.useState<ResolvedTheme>('dark');
  const [vibe, setVibeState] = React.useState<KaasuVibe>('tanglish');
  const [showPaise, setShowPaise] = React.useState(true);
  const [refreshCounter, setRefreshCounter] = React.useState(0);
  const [activeModal, setActiveModal] = React.useState<ModalKind>(null);
  const [modalSelection, setModalSelection] = React.useState<ModalSelection>({});
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = React.useCallback(
    (text: string, tone: 'default' | 'success' | 'danger' = 'success') => {
      if (tone === 'danger') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      setToast({ id: Date.now(), text, tone });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToast(null), 2800);
    },
    [],
  );

  React.useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setActiveModal(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [{ token }, savedTheme, savedVibe] = await Promise.all([
          initApiClient(),
          AsyncStorage.getItem(THEME_STORAGE_KEY),
          AsyncStorage.getItem(VIBE_STORAGE_KEY),
        ]);
        if (!active) return;
        if (savedTheme === 'light' || savedTheme === 'dark') {
          setThemeState(savedTheme);
        }
        if (savedVibe === 'classic' || savedVibe === 'tanglish') {
          setVibeState(savedVibe);
        }

        if (token) {
          try {
            const settings = await apiFetch<UserSettingsDTO>('/api/settings');
            if (!active) return;
            setUser({ id: 'me', name: settings.name, email: settings.email });
            setShowPaise(settings.showPaise);
            if (!savedTheme && (settings.theme === 'light' || settings.theme === 'dark')) {
              setThemeState(settings.theme);
            }
          } catch {
            await setAuthToken(null);
            if (active) setUser(null);
          }
        }
      } finally {
        if (active) setInitializing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setTheme = React.useCallback((mode: ResolvedTheme) => {
    setThemeState(mode);
    void AsyncStorage.setItem(THEME_STORAGE_KEY, mode).catch(() => {});
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const setVibe = React.useCallback((next: KaasuVibe) => {
    setVibeState(next);
    void AsyncStorage.setItem(VIBE_STORAGE_KEY, next).catch(() => {});
  }, []);

  const triggerRefresh = React.useCallback(() => {
    setRefreshCounter((c) => c + 1);
  }, []);

  const openModal = React.useCallback((kind: ModalKind, selection: ModalSelection = {}) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setModalSelection(selection);
    setActiveModal(kind);
  }, []);

  const closeModal = React.useCallback(() => {
    setActiveModal(null);
  }, []);

  const signIn = React.useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/mobile-login', {
      method: 'POST',
      skipAuthRedirect: true,
      body: JSON.stringify({ email: email.trim().toLowerCase(), password, rememberMe: true }),
    });
    await setAuthToken(res.token);
    setUser(res.user);
    try {
      const settings = await apiFetch<UserSettingsDTO>('/api/settings');
      setShowPaise(settings.showPaise);
    } catch {
      // Non-blocking
    }
    setRefreshCounter((c) => c + 1);
  }, []);

  const signUp = React.useCallback(async (name: string, email: string, password: string) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/mobile-register', {
      method: 'POST',
      skipAuthRedirect: true,
      body: JSON.stringify({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      }),
    });
    await setAuthToken(res.token);
    setUser(res.user);
    setShowPaise(true);
    setRefreshCounter((c) => c + 1);
  }, []);

  const signOut = React.useCallback(async () => {
    await setAuthToken(null);
    setUser(null);
    setActiveModal(null);
  }, []);

  const updateUserName = React.useCallback((name: string) => {
    setUser((prev) => (prev ? { ...prev, name } : prev));
  }, []);

  const colors = theme === 'dark' ? DARK_COLORS : LIGHT_COLORS;
  const copy = React.useMemo(() => getKaasuCopy(vibe), [vibe]);

  return (
    <AppContext.Provider
      value={{
        user,
        initializing,
        theme,
        colors,
        setTheme,
        toggleTheme,
        vibe,
        setVibe,
        copy,
        showPaise,
        setShowPaise,
        refreshCounter,
        triggerRefresh,
        activeModal,
        modalSelection,
        openModal,
        closeModal,
        toast,
        showToast,
        signIn,
        signUp,
        signOut,
        updateUserName,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = React.useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
