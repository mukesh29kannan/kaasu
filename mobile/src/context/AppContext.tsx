import * as React from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import {
  apiFetch,
  getAuthScope,
  initApiClient,
  setAuthToken,
  setUnauthorizedHandler,
} from '@/lib/api';
import { authenticateWithBiometrics, getBiometricCapabilities } from '@/lib/biometrics';
import { clearWidgetSnapshot, syncDashboardToWidget, syncWidgetAuthToken } from '@/lib/widget-sync';
import {
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
  isLikelyNetworkError,
  readCachedJson,
  removeOfflineMutation,
  writeCachedJson,
  type QueuedMutation,
} from '@/lib/offline-queue';
import { getKaasuCopy, type KaasuVibe } from '@/lib/tanglish';
import { DARK_COLORS, LIGHT_COLORS, type KaasuColors, type ResolvedTheme } from '@/theme/tokens';
import type { AuthUser, DashboardSummaryDTO, UserSettingsDTO } from '@/types/finance';

export type ModalKind =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'adjustment'
  | 'account'
  | 'credit_card'
  | 'card_bill'
  | 'person'
  | 'edit_person'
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
  amount?: string;
  description?: string;
  categoryId?: string;
  notes?: string;
  smsAlertId?: string;
  importedSms?: boolean;
  editPerson?: {
    id: string;
    name: string;
    phone?: string;
    email?: string;
    description?: string;
    notes?: string;
  };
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
  biometricAvailable: boolean;
  biometricLabel: string;
  biometricLockEnabled: boolean;
  isLocked: boolean;
  isAppObscured: boolean;
  setBiometricLockEnabled: (enabled: boolean) => Promise<boolean>;
  unlockVault: () => Promise<boolean>;
  refreshCounter: number;
  triggerRefresh: () => void;
  activeModal: ModalKind;
  modalSelection: ModalSelection;
  openModal: (kind: ModalKind, selection?: ModalSelection) => void;
  closeModal: () => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'default' | 'success' | 'danger') => void;
  pendingQueue: QueuedMutation[];
  isSyncingQueue: boolean;
  enqueueOfflineAction: (input: {
    path: string;
    method: 'POST' | 'PATCH' | 'DELETE';
    body: string;
    idempotencyKey: string;
    label: string;
  }) => Promise<void>;
  syncOfflineQueue: (opts?: { silent?: boolean }) => Promise<void>;
  removePendingAction: (id: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateUserName: (name: string) => void;
}

const THEME_STORAGE_KEY = 'kaasu_theme_mode';
const VIBE_STORAGE_KEY = 'kaasu_vibe_mode';
const BIOMETRIC_STORAGE_KEY = 'kaasu_biometric_lock_enabled';

const AppContext = React.createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<AuthUser | null>(null);
  const [initializing, setInitializing] = React.useState(true);
  const [theme, setThemeState] = React.useState<ResolvedTheme>('dark');
  const [vibe, setVibeState] = React.useState<KaasuVibe>('classic');
  const [showPaise, setShowPaise] = React.useState(true);
  const [biometricAvailable, setBiometricAvailable] = React.useState(false);
  const [biometricLabel, setBiometricLabel] = React.useState('Face ID');
  const [biometricLockEnabled, setBiometricLockEnabledState] = React.useState(false);
  const [isLocked, setIsLocked] = React.useState(false);
  const [isAppObscured, setIsAppObscured] = React.useState(false);
  const [refreshCounter, setRefreshCounter] = React.useState(0);
  const [activeModal, setActiveModal] = React.useState<ModalKind>(null);
  const [modalSelection, setModalSelection] = React.useState<ModalSelection>({});
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [pendingQueue, setPendingQueue] = React.useState<QueuedMutation[]>([]);
  const [isSyncingQueue, setIsSyncingQueue] = React.useState(false);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const wentToBackgroundRef = React.useRef(false);
  const promptingBiometricRef = React.useRef(false);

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
      setIsLocked(false);
      setIsAppObscured(false);
      setPendingQueue([]);
      clearWidgetSnapshot();
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const syncOfflineQueue = React.useCallback(
    async (opts: { silent?: boolean } = {}) => {
      const owner = getAuthScope();
      setIsSyncingQueue(true);
      try {
        const res = await flushOfflineQueue();
        const latest = await getOfflineQueue();
        if (getAuthScope() !== owner) return;
        setPendingQueue(latest);
        if (res.syncedCount > 0) {
          setRefreshCounter((c) => c + 1);
          showToast(
            `Synced ${res.syncedCount} offline ${res.syncedCount === 1 ? 'entry' : 'entries'}`,
          );
        }
        if (res.reviewCount > 0) {
          showToast(
            `${res.reviewCount} offline ${res.reviewCount === 1 ? 'entry needs' : 'entries need'} review`,
            'danger',
          );
        } else if (!opts.silent && res.remainingCount > 0 && !res.unauthorized) {
          showToast('Still offline — will retry automatically', 'danger');
        }
      } catch {
        showToast('Unable to read or update local entries. Try again.', 'danger');
      } finally {
        setIsSyncingQueue(false);
      }
    },
    [showToast],
  );

  const enqueueOfflineAction = React.useCallback(
    async (input: {
      path: string;
      method: 'POST' | 'PATCH' | 'DELETE';
      body: string;
      idempotencyKey: string;
      label: string;
    }) => {
      const owner = getAuthScope();
      const next = await enqueueOfflineMutation(input);
      if (getAuthScope() === owner) setPendingQueue(next);
    },
    [],
  );

  const removePendingAction = React.useCallback(async (id: string) => {
    const owner = getAuthScope();
    const next = await removeOfflineMutation(id);
    if (getAuthScope() === owner) setPendingQueue(next);
  }, []);

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [{ token }, savedTheme, savedVibe, savedBioLock, bioCaps] = await Promise.all([
          initApiClient(),
          AsyncStorage.getItem(THEME_STORAGE_KEY),
          AsyncStorage.getItem(VIBE_STORAGE_KEY),
          AsyncStorage.getItem(BIOMETRIC_STORAGE_KEY),
          getBiometricCapabilities(),
        ]);
        if (!active) return;
        const savedQueue = token ? await getOfflineQueue().catch(() => []) : [];
        if (!active) return;
        setPendingQueue(savedQueue);
        if (savedTheme === 'light' || savedTheme === 'dark') {
          setThemeState(savedTheme);
        }
        if (savedVibe === 'classic' || savedVibe === 'tanglish') {
          setVibeState(savedVibe);
        }
        setBiometricAvailable(bioCaps.available);
        setBiometricLabel(bioCaps.label);
        const lockOn = savedBioLock === '1' && bioCaps.available;
        setBiometricLockEnabledState(lockOn);

        if (token) {
          try {
            const settings = await apiFetch<UserSettingsDTO>('/api/settings');
            if (!active) return;
            void writeCachedJson('settings', settings);
            setUser({ id: 'me', name: settings.name, email: settings.email });
            setShowPaise(settings.showPaise);
            if (!savedTheme && (settings.theme === 'light' || settings.theme === 'dark')) {
              setThemeState(settings.theme);
            }
            if (lockOn) {
              setIsLocked(true);
            }
            void syncWidgetAuthToken(token);
            if (savedQueue.length > 0) {
              void syncOfflineQueue({ silent: true });
            }
            void apiFetch<DashboardSummaryDTO>('/api/dashboard')
              .then((summary) => {
                void writeCachedJson('dashboard', summary);
                return syncDashboardToWidget(summary, settings.showPaise);
              })
              .catch(() => {});
          } catch (err) {
            if (isLikelyNetworkError(err)) {
              const cachedSettings = await readCachedJson<UserSettingsDTO>('settings');
              if (!active) return;
              if (cachedSettings) {
                setUser({ id: 'me', name: cachedSettings.name, email: cachedSettings.email });
                setShowPaise(cachedSettings.showPaise);
                if (lockOn) setIsLocked(true);
              } else {
                setUser({ id: 'me', name: 'Kaasu Member', email: '' });
                if (lockOn) setIsLocked(true);
              }
            } else {
              await setAuthToken(null);
              if (active) setUser(null);
            }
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

  // Refresh ledger & flush offline queue when returning from background
  React.useEffect(() => {
    if (!user) return;
    let wasBackground = false;
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'background') {
        wasBackground = true;
      } else if (nextState === 'active' && wasBackground) {
        wasBackground = false;
        void syncOfflineQueue({ silent: true });
        setRefreshCounter((c) => c + 1);
      }
    });
    return () => sub.remove();
  }, [user, syncOfflineQueue]);

  // Periodically retry pending offline mutations while signed in
  React.useEffect(() => {
    if (!user || pendingQueue.length === 0) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        void syncOfflineQueue({ silent: true });
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [user, pendingQueue.length, syncOfflineQueue]);

  // Lock on background & obscure in iOS App Switcher when Face ID Lock is enabled
  React.useEffect(() => {
    if (!user || !biometricLockEnabled) {
      setIsAppObscured(false);
      wentToBackgroundRef.current = false;
      return;
    }

    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'background') {
        wentToBackgroundRef.current = true;
        setIsAppObscured(true);
        setIsLocked(true);
      } else if (nextState === 'inactive') {
        // Only obscure for App Switcher if not currently presenting the Face ID prompt
        if (!promptingBiometricRef.current) {
          setIsAppObscured(true);
        }
      } else if (nextState === 'active') {
        setIsAppObscured(false);
        if (wentToBackgroundRef.current) {
          wentToBackgroundRef.current = false;
          setIsLocked(true);
        }
      }
    });

    return () => sub.remove();
  }, [user, biometricLockEnabled]);

  const setBiometricLockEnabled = React.useCallback(
    async (enabled: boolean): Promise<boolean> => {
      const caps = await getBiometricCapabilities();
      setBiometricAvailable(caps.available);
      setBiometricLabel(caps.label);

      if (enabled) {
        if (!caps.available) {
          showToast(
            `${caps.label} is not set up on this ${Platform.OS === 'ios' ? 'iPhone' : 'device'}`,
            'danger',
          );
          return false;
        }
        promptingBiometricRef.current = true;
        const ok = await authenticateWithBiometrics(`Enable ${caps.label} Lock for Kaasu`);
        promptingBiometricRef.current = false;
        if (!ok) {
          showToast(`${caps.label} verification cancelled`, 'danger');
          return false;
        }
        setBiometricLockEnabledState(true);
        await AsyncStorage.setItem(BIOMETRIC_STORAGE_KEY, '1');
        showToast(`${caps.label} Lock enabled`);
        return true;
      }

      promptingBiometricRef.current = true;
      const ok = await authenticateWithBiometrics(`Disable ${caps.label} Lock`);
      promptingBiometricRef.current = false;
      if (!ok) {
        return false;
      }
      setBiometricLockEnabledState(false);
      setIsLocked(false);
      setIsAppObscured(false);
      await AsyncStorage.setItem(BIOMETRIC_STORAGE_KEY, '0');
      showToast(`${caps.label} Lock disabled`);
      return true;
    },
    [showToast],
  );

  const unlockVault = React.useCallback(async (): Promise<boolean> => {
    promptingBiometricRef.current = true;
    try {
      const ok = await authenticateWithBiometrics(`Unlock Kaasu with ${biometricLabel}`);
      if (ok) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setIsLocked(false);
        setIsAppObscured(false);
      }
      return ok;
    } finally {
      promptingBiometricRef.current = false;
    }
  }, [biometricLabel]);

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
    setPendingQueue(await getOfflineQueue().catch(() => []));
    void syncWidgetAuthToken(res.token);
    setIsLocked(false);
    setUser(res.user);
    let nextShowPaise = true;
    try {
      const settings = await apiFetch<UserSettingsDTO>('/api/settings');
      nextShowPaise = settings.showPaise;
      setShowPaise(settings.showPaise);
    } catch {
      // Non-blocking
    }
    void apiFetch<DashboardSummaryDTO>('/api/dashboard')
      .then((summary) => syncDashboardToWidget(summary, nextShowPaise))
      .catch(() => {});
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
    setPendingQueue(await getOfflineQueue().catch(() => []));
    void syncWidgetAuthToken(res.token);
    setIsLocked(false);
    setUser(res.user);
    setShowPaise(true);
    void apiFetch<DashboardSummaryDTO>('/api/dashboard')
      .then((summary) => syncDashboardToWidget(summary, true))
      .catch(() => {});
    setRefreshCounter((c) => c + 1);
  }, []);

  const signOut = React.useCallback(async () => {
    await setAuthToken(null);
    setUser(null);
    setActiveModal(null);
    setIsLocked(false);
    setIsAppObscured(false);
    setPendingQueue([]);
    clearWidgetSnapshot();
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
        biometricAvailable,
        biometricLabel,
        biometricLockEnabled,
        isLocked,
        isAppObscured,
        setBiometricLockEnabled,
        unlockVault,
        refreshCounter,
        triggerRefresh,
        activeModal,
        modalSelection,
        openModal,
        closeModal,
        toast,
        showToast,
        pendingQueue,
        isSyncingQueue,
        enqueueOfflineAction,
        syncOfflineQueue,
        removePendingAction,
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
