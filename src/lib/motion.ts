/**
 * Shared Kaasu motion tokens — calm, deliberate, native-feeling curves.
 * All motion components automatically honor `<MotionConfig reducedMotion="user">`.
 */

export const KAASU_EASE = [0.22, 1, 0.36, 1] as const;

export const KAASU_DURATION = {
  micro: 0.14,
  fast: 0.2,
  normal: 0.28,
  slow: 0.42,
} as const;

export const KAASU_SPRING = {
  snappy: { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.9 },
  gentle: { type: 'spring' as const, stiffness: 320, damping: 30, mass: 1 },
} as const;

export const PAGE_TRANSITION = {
  initial: { opacity: 0, y: 5 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: KAASU_DURATION.fast, ease: KAASU_EASE },
} as const;
