'use client';

import { useSyncExternalStore } from 'react';
import type { ThemePreference } from '@/types/finance';

const MEDIA = '(prefers-color-scheme: dark)';
const EVENT = 'kaasu:theme';

function normalize(value: string | null | undefined): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'dark';
}

export function currentPreference(): ThemePreference {
  return normalize(document.documentElement.dataset.kaasuTheme);
}

function applyTheme(preference: ThemePreference) {
  const root = document.documentElement;
  const resolved =
    preference === 'system' ? (matchMedia(MEDIA).matches ? 'dark' : 'light') : preference;
  const bg = resolved === 'light' ? '#f5f5f5' : '#0a0a0a';
  root.dataset.kaasuTheme = preference;
  root.classList.toggle('dark', resolved === 'dark');
  root.classList.toggle('light', resolved === 'light');
  root.style.colorScheme = resolved;
  root.style.backgroundColor = bg;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', bg);
}

/** Update CSS, resolved appearance and browser preference atomically, before notifying React. */
export function setTheme(preference: ThemePreference) {
  applyTheme(preference);
  try {
    localStorage.setItem('theme', preference);
  } catch {
    // Private/blocked storage must not prevent an appearance change.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(notify: () => void) {
  const media = matchMedia(MEDIA);
  const onMedia = () => {
    if (currentPreference() === 'system') applyTheme('system');
    notify();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === 'theme' || event.key === null) {
      applyTheme(normalize(event.newValue));
      notify();
    }
  };
  media.addEventListener('change', onMedia);
  window.addEventListener('storage', onStorage);
  window.addEventListener(EVENT, notify);
  return () => {
    media.removeEventListener('change', onMedia);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(EVENT, notify);
  };
}

const getSnapshot = () =>
  `${currentPreference()}:${document.documentElement.classList.contains('dark') ? 'dark' : 'light'}`;
const getServerSnapshot = () => 'dark:dark';

export function useKaasuTheme() {
  const [theme, resolvedTheme] = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  ).split(':');
  return { theme: normalize(theme), resolvedTheme: resolvedTheme || undefined, setTheme };
}
