'use client';
import { useCallback, useEffect, useRef } from 'react';
/** Ignore stale responses after a filter change, refresh, or unmount. */
export function useRequestGate() {
  const current = useRef<symbol | null>(null);
  useEffect(
    () => () => {
      current.current = null;
    },
    [],
  );
  return useCallback(() => {
    const ticket = Symbol();
    current.current = ticket;
    return () => current.current === ticket;
  }, []);
}
