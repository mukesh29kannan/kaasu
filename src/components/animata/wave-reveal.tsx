'use client';

import * as React from 'react';
import { cn } from '@/lib/utils/cn';

/**
 * Calm structural section wrapper.
 * Route-level entrance motion is handled once by AppShell so individual sections
 * never flash semi-transparent or delay interactivity.
 */
export function BlurFade({
  children,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  yOffset?: number;
  className?: string;
}) {
  return <div className={cn(className)}>{children}</div>;
}
