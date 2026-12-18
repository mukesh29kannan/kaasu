'use client';

import * as React from 'react';
import { DepthSurface } from '@/components/ui/depth-surface';
import { cn } from '@/lib/utils/cn';

type AccentTone = 'gold' | 'subtle' | 'emerald' | 'crimson';
export interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  accent?: AccentTone;
  glowBorder?: boolean;
  delay?: number;
}
export function SpotlightCard({
  children,
  className,
  accent = 'subtle',
  glowBorder = false,
}: SpotlightCardProps) {
  return (
    <DepthSurface
      data-accent={accent}
      className={cn(
        'luxury-card border border-border text-foreground',
        glowBorder && 'ring-1 ring-primary/20',
        className,
      )}
    >
      <div className="relative z-10">{children}</div>
    </DepthSurface>
  );
}
