import { useEffect, useRef, type MutableRefObject } from 'react';
import type { PlayerId } from '../game/types';

export interface CanvasImpactEvent {
  player: PlayerId;
  xNorm: number; // 0..1 viewport X
  yNorm: number; // 0..1 viewport Y
  blocked?: boolean;
}

export interface ArenaCanvasSharedState {
  displayPosition: number; // -100..+100 (+100 = top/red winning)
  topCpm: number;
  bottomCpm: number;
  koEnabled: boolean;
  isUrgent: boolean;
  pendingImpacts: CanvasImpactEvent[];
  requestDraw: () => void;
}

interface RingParticle {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
  blocked: boolean;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface ArenaCanvasProps {
  sharedRef: MutableRefObject<ArenaCanvasSharedState>;
}

const MAX_RINGS = 28;
const MAX_SPARKS = 84;

/**
 * Transparent event-driven 60 FPS pixel VFX overlay above the pads & stage.
 * Renders square pixel tap shockwaves, retro burst sparks, and final-10s urgency border
 * without occluding the underlying pixel sports-day stage or pads.
 */
export function ArenaCanvas({ sharedRef }: ArenaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rings: RingParticle[] = Array.from({ length: MAX_RINGS }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 0,
      maxRadius: 96,
      alpha: 0,
      color: '#e8383d',
      blocked: false,
    }));
    let ringCursor = 0;

    const sparks: SparkParticle[] = Array.from({ length: MAX_SPARKS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.35,
      size: 4,
      color: '#FFFFFF',
    }));
    let sparkCursor = 0;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let isRunning = false;
    let lastTime = performance.now();

    const spawnRing = (
      x: number,
      y: number,
      player: PlayerId,
      blocked: boolean,
    ) => {
      const r = rings[ringCursor];
      ringCursor = (ringCursor + 1) % MAX_RINGS;
      r.active = true;
      r.x = x;
      r.y = y;
      r.radius = blocked ? 12 : 18;
      r.maxRadius = blocked ? 52 : Math.min(width, height) * 0.16;
      r.alpha = blocked ? 0.9 : 0.78;
      r.blocked = blocked;
      r.color = blocked
        ? '#ffd23f'
        : player === 'top'
          ? '#ff8f86'
          : '#8fc4ff';
    };

    const spawnTapBurst = (
      x: number,
      y: number,
      player: PlayerId,
      isFever: boolean,
    ) => {
      const pullDir = player === 'top' ? 1 : -1; // sparks fly toward the center stage!
      const palette =
        player === 'top'
          ? ['#ff8f86', '#e8383d', '#ffd23f', '#ffffff']
          : ['#8fc4ff', '#2f6fe0', '#ffd23f', '#ffffff'];
      const count = isFever ? 10 : 6;
      for (let i = 0; i < count; i++) {
        const s = sparks[sparkCursor];
        sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
        s.active = true;
        s.x = x + (Math.random() - 0.5) * 32;
        s.y = y + (Math.random() - 0.5) * 14;
        s.vx = (Math.random() - 0.5) * 180;
        s.vy = pullDir * (80 + Math.random() * 190);
        s.maxLife = 0.22 + Math.random() * 0.2;
        s.life = s.maxLife;
        s.size = isFever ? 6 : 4;
        s.color = palette[i % palette.length];
      }
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const state = sharedRef.current;
      const redFever = state.topCpm >= 250;
      const blueFever = state.bottomCpm >= 250;

      while (state.pendingImpacts.length > 0) {
        const ev = state.pendingImpacts.pop()!;
        const px = ev.xNorm * width;
        const py = ev.yNorm * height;
        spawnRing(px, py, ev.player, Boolean(ev.blocked));
        if (!ev.blocked) {
          spawnTapBurst(
            px,
            py,
            ev.player,
            ev.player === 'top' ? redFever : blueFever,
          );
        }
      }

      ctx.clearRect(0, 0, width, height);

      // 1. Pooled pixel-styled square tap shockwaves
      let hasActiveParticles = false;
      for (let i = 0; i < MAX_RINGS; i++) {
        const r = rings[i];
        if (!r.active) continue;
        r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 12);
        r.alpha -= dt * (r.blocked ? 3.2 : 2.6);
        if (r.alpha <= 0.04) {
          r.active = false;
          continue;
        }
        hasActiveParticles = true;
        ctx.save();
        ctx.globalAlpha = Math.max(0, r.alpha);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.blocked ? 4 : 3;
        if (r.blocked) {
          ctx.setLineDash([8, 6]);
        }
        const half = Math.round(r.radius);
        ctx.strokeRect(
          Math.round(r.x) - half,
          Math.round(r.y) - half,
          half * 2,
          half * 2,
        );
        ctx.restore();
      }

      // 2. Pooled square pixel tap burst sparks
      for (let i = 0; i < MAX_SPARKS; i++) {
        const s = sparks[i];
        if (!s.active) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.active = false;
          continue;
        }
        hasActiveParticles = true;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.92;
        s.vy *= 0.92;

        const sz = Math.round(s.size);
        ctx.fillStyle = '#16121e';
        ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 1, sz + 2, sz + 2);
        ctx.fillStyle = s.color;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), sz, sz);
      }

      // 3. Final-10s urgency pixel frame pulse
      if (state.isUrgent) {
        const on = Math.floor(now / 180) % 2 === 0;
        ctx.strokeStyle = on ? 'rgba(255, 210, 63, 0.72)' : 'rgba(232, 56, 61, 0.45)';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, width - 6, height - 6);
      }

      if (hasActiveParticles || state.isUrgent || state.pendingImpacts.length > 0) {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        isRunning = false;
        rafId = 0;
      }
    };

    const requestDraw = () => {
      if (isRunning) return;
      isRunning = true;
      lastTime = performance.now();
      rafId = requestAnimationFrame(drawFrame);
    };

    sharedRef.current.requestDraw = requestDraw;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      requestDraw();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(document.documentElement);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      sharedRef.current.requestDraw = () => {};
    };
  }, [sharedRef]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="arena-canvas"
      className="fixed inset-0 z-20 pointer-events-none"
      aria-hidden="true"
    />
  );
}
