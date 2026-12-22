'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useKaasuTheme } from '@/components/layout/use-kaasu-theme';
import { balanceGrowth, treeStage } from './growth';
import { createTreeRenderer } from './render';

export function BalanceTree({ paise }: { paise: number }) {
  const growth = balanceGrowth(paise);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useKaasuTheme();
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [ready, setReady] = useState(false);
  const isDarkTheme =
    resolvedTheme !== undefined
      ? resolvedTheme === 'dark'
      : typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const settings = useRef({ growth, night: isDarkTheme, paused: false, reduced: false });
  const redraw = useRef<(immediate?: boolean) => void>(() => {});

  useEffect(() => {
    settings.current = { growth, night: isDarkTheme, paused, reduced };
    redraw.current(true);
  }, [growth, paused, reduced, isDarkTheme]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const renderer = createTreeRenderer(el);
    if (!renderer) return;

    let closed = false;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = true,
      frame = 0,
      last = 0,
      time = 0,
      yaw = 0,
      targetYaw = 0;
    let target = settings.current.growth;
    let frameCount = 0;
    let current = target,
      start = target,
      elapsed = 1;

    const syncCanvasSize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.min(1600, Math.max(4, Math.round(el.clientWidth * dpr)));
      const height = Math.min(900, Math.max(4, Math.round(el.clientHeight * dpr)));
      if (el.width !== width || el.height !== height) {
        el.width = width;
        el.height = height;
      }
    };

    const draw = (now: number) => {
      frame = 0;
      const { night, growth, paused, reduced } = settings.current;
      const still = reduced || paused;
      if (closed) return;
      if (!still && (!visible || document.hidden)) return;
      if (target !== growth) {
        start = current;
        target = growth;
        elapsed = 0;
      }

      // Silky 60fps during growth transitions & drag; gentle 30fps during calm ambient sway
      const dt = last ? Math.max(0, Math.min(0.08, (now - last) / 1000)) : 0;
      const activeTransition = elapsed < 1 || Math.abs(targetYaw - yaw) > 0.002;
      if (!still && last && dt < (activeTransition ? 0.014 : 0.032)) {
        frame = requestAnimationFrame(draw);
        return;
      }
      last = now;

      if (still) {
        elapsed = 1;
        yaw = targetYaw = 0;
      } else {
        time += dt;
        elapsed = Math.min(1, elapsed + dt / 1.35);
        yaw += (targetYaw - yaw) * (1 - Math.exp(-dt * 7));
      }

      // Smooth cubic ease-in-out for organic, unhurried botanical growth
      const t = elapsed;
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      current = start + (target - start) * ease;
      const impulse = Math.sign(target - start) * Math.sin(elapsed * Math.PI * 1.5) * (1 - elapsed);

      const renderStart = performance.now();
      renderer.draw(current, yaw, time, night, impulse);
      frameCount++;
      if (frameCount === 1 || frameCount % 20 === 0)
        el.dataset.renderMs = (performance.now() - renderStart).toFixed(2);
      el.dataset.frames = String(frameCount);
      el.dataset.phase = time.toFixed(3);
      el.dataset.rebuilds = String(renderer.rebuilds);
      el.dataset.motion = still ? 'still' : 'live';
      el.dataset.growth = String(current);
      if (!still) frame = requestAnimationFrame(draw);
    };

    function wake(immediate = false) {
      cancelAnimationFrame(frame);
      last = 0;
      if (immediate) {
        syncCanvasSize();
        draw(performance.now());
      } else {
        frame = requestAnimationFrame(draw);
      }
    }

    const preference = () => {
      settings.current.reduced = media.matches;
      setReduced(media.matches);
      wake(true);
    };

    let resizeFrame = 0;
    const resize = new ResizeObserver(() => {
      // Resize the backing buffer in a frame outside observer delivery.
      // Safari/WebKit can otherwise report a ResizeObserver loop.
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        if (!closed) wake(true);
      });
    });

    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      wake();
    });

    const point = (e: PointerEvent) => {
      const bounds = el.getBoundingClientRect();
      targetYaw = ((e.clientX - bounds.left) / bounds.width - 0.5) * 1.1;
    };
    const release = () => {
      targetYaw = 0;
    };

    const onVisibility = () => wake();
    observer.observe(el);
    resize.observe(el);
    document.addEventListener('visibilitychange', onVisibility);
    media.addEventListener('change', preference);
    el.addEventListener('pointermove', point);
    el.addEventListener('pointerdown', point);
    el.addEventListener('pointerleave', release);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    redraw.current = wake;

    syncCanvasSize();
    preference();
    setReady(true);

    return () => {
      closed = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(resizeFrame);
      redraw.current = () => {};
      document.removeEventListener('visibilitychange', onVisibility);
      media.removeEventListener('change', preference);
      el.removeEventListener('pointermove', point);
      el.removeEventListener('pointerdown', point);
      el.removeEventListener('pointerleave', release);
      el.removeEventListener('pointerup', release);
      el.removeEventListener('pointercancel', release);
      observer.disconnect();
      resize.disconnect();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="grove-scene" data-renderer={ready ? 'canvas' : 'loading'} data-target={growth}>
      <div
        className="grove-frame"
        role="img"
        aria-label={'Balance tree, ' + treeStage(growth).toLowerCase()}
      >
        <canvas ref={canvas} aria-hidden="true" className="grove-model" />
      </div>
      {ready && !reduced && (
        <button
          type="button"
          className="tree-pause"
          onClick={() => setPaused((v) => !v)}
          aria-label={paused ? 'Resume tree animation' : 'Pause tree animation'}
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
      )}
    </div>
  );
}
