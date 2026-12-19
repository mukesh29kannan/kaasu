'use client';

import { useSyncExternalStore } from 'react';
import { getKaasuCopy, type KaasuVibe } from './tanglish';

const STORAGE_KEY = 'kaasu:vibe';
const EVENT = 'kaasu:vibechange';

function normalizeVibe(value: string | null | undefined): KaasuVibe {
  return value === 'classic' ? 'classic' : 'tanglish';
}

export function getStoredVibe(): KaasuVibe {
  if (typeof window === 'undefined') return 'tanglish';
  try {
    return normalizeVibe(localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'tanglish';
  }
}

export function setKaasuVibe(next: KaasuVibe) {
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore restricted storage environments.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) notify();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(EVENT, notify);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(EVENT, notify);
  };
}

const getServerSnapshot = (): KaasuVibe => 'tanglish';

export function useKaasuVibe() {
  const vibe = useSyncExternalStore(subscribe, getStoredVibe, getServerSnapshot);
  return {
    vibe,
    setVibe: setKaasuVibe,
    copy: getKaasuCopy(vibe),
  };
}
