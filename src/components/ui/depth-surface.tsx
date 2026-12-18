'use client';

import * as React from 'react';
import { cn } from '@/lib/utils/cn';

/** Pointer lighting is written directly to CSS, without rerendering finance content. */
export function DepthSurface({
  className,
  children,
  onPointerMove,
  onPointerLeave,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const illuminate = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(event);
    if (
      event.pointerType === 'touch' ||
      !window.matchMedia(
        '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
      ).matches
    )
      return;
    const element = event.currentTarget;
    const box = element.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
    const y = Math.max(0, Math.min(1, (event.clientY - box.top) / box.height));
    element.style.setProperty('--light-x', `${x * 100}%`);
    element.style.setProperty('--light-y', `${y * 100}%`);
    element.style.setProperty('--tilt-x', `${(0.5 - y) * 2}deg`);
    element.style.setProperty('--tilt-y', `${(x - 0.5) * 2}deg`);
  };
  return (
    <div
      {...props}
      className={cn('depth-surface', className)}
      onPointerMove={illuminate}
      onPointerLeave={(event) => {
        event.currentTarget.style.removeProperty('--tilt-x');
        event.currentTarget.style.removeProperty('--tilt-y');
        onPointerLeave?.(event);
      }}
    >
      {children}
    </div>
  );
}
