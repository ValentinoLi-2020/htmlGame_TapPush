import { useEffect, useRef } from 'react';
import type { PlayerId } from '../game/types';

export interface CanvasImpactEvent {
  player: PlayerId;
  xNorm: number; // 0..1 viewport X
  yNorm: number; // 0..1 viewport Y
  blocked?: boolean;
}

export interface ArenaCanvasSharedState {
  displayPosition: number; // -100..+100 (+100 = top/red pushing down)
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
  sharedRef: React.MutableRefObject<ArenaCanvasSharedState>;
}

const MAX_RINGS = 28;
const MAX_SPARKS = 84;

export function ArenaCanvas({ sharedRef }: ArenaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Pre-allocated zero-GC ring buffers
    const rings: RingParticle[] = Array.from({ length: MAX_RINGS }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 0,
      maxRadius: 120,
      alpha: 0,
      color: '#F43F5E',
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
      maxLife: 0.4,
      size: 3,
      color: '#FFFFFF',
    }));
    let sparkCursor = 0;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let isRunning = false;
    let lastTime = performance.now();
    let lastRenderedPos = NaN;
    let lastRenderedKo: boolean | null = null;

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
      r.radius = blocked ? 14 : 20;
      r.maxRadius = blocked ? 64 : Math.min(width, height) * 0.24;
      r.alpha = blocked ? 0.9 : 0.78;
      r.blocked = blocked;
      r.color = blocked
        ? '#F59E0B'
        : player === 'top'
          ? '#FB7185'
          : '#60A5FA';
    };

    const spawnClashSparks = (
      clashY: number,
      player: PlayerId,
      count: number,
    ) => {
      const pushDir = player === 'top' ? 1 : -1;
      const color = player === 'top' ? '#FDA4AF' : '#93C5FD';
      for (let i = 0; i < count; i++) {
        const s = sparks[sparkCursor];
        sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
        s.active = true;
        s.x = width * (0.1 + Math.random() * 0.8);
        s.y = clashY + (Math.random() - 0.5) * 6;
        s.vx = (Math.random() - 0.5) * 220;
        s.vy = pushDir * (120 + Math.random() * 260);
        s.maxLife = 0.24 + Math.random() * 0.26;
        s.life = s.maxLife;
        s.size = 2 + Math.random() * 3;
        s.color = i % 3 === 0 ? '#FFFFFF' : color;
      }
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const state = sharedRef.current;
      const ratio = 0.5 + (state.displayPosition / 100) * 0.36;
      const clashY = Math.round(height * Math.max(0.12, Math.min(0.88, ratio)));

      while (state.pendingImpacts.length > 0) {
        const ev = state.pendingImpacts.pop()!;
        const px = ev.xNorm * width;
        const py = ev.yNorm * height;
        spawnRing(px, py, ev.player, Boolean(ev.blocked));
        if (!ev.blocked) {
          spawnClashSparks(clashY, ev.player, 9);
        }
      }

      // 1. Paint Crimson Top Territory (0 -> clashY)
      const topGrad = ctx.createLinearGradient(0, 0, 0, Math.max(1, clashY));
      topGrad.addColorStop(0, '#1B070D');
      topGrad.addColorStop(0.65, '#3A0A18');
      topGrad.addColorStop(1, '#881337');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, width, clashY);

      // 2. Paint Cobalt Bottom Territory (clashY -> height)
      const botGrad = ctx.createLinearGradient(0, clashY, 0, height);
      botGrad.addColorStop(0, '#1D4ED8');
      botGrad.addColorStop(0.35, '#0B1D42');
      botGrad.addColorStop(1, '#070F22');
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, clashY, width, height - clashY);

      // 3. Precision arena scale ticks along both outer vertical rails
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      const tickCount = 20;
      for (let i = 1; i < tickCount; i++) {
        const ty = (height * i) / tickCount;
        const len = i === 10 ? 20 : i % 5 === 0 ? 13 : 6;
        ctx.beginPath();
        ctx.moveTo(0, ty);
        ctx.lineTo(len, ty);
        ctx.moveTo(width - len, ty);
        ctx.lineTo(width, ty);
        ctx.stroke();
      }

      // 4. KO danger lines (14% and 86%) when KO mode is active
      if (state.koEnabled) {
        const koTopY = Math.round(height * 0.14);
        const koBotY = Math.round(height * 0.86);
        ctx.save();
        ctx.setLineDash([8, 8]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.36)';
        ctx.beginPath();
        ctx.moveTo(0, koTopY);
        ctx.lineTo(width, koTopY);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(96, 165, 250, 0.36)';
        ctx.beginPath();
        ctx.moveTo(0, koBotY);
        ctx.lineTo(width, koBotY);
        ctx.stroke();
        ctx.restore();
      }

      // 5. High-Visibility Dynamic Clash Laser Beam + Side Emitters
      const outerAuraColor =
        state.displayPosition > 2
          ? 'rgba(244, 63, 94, 0.65)'
          : state.displayPosition < -2
            ? 'rgba(59, 130, 246, 0.65)'
            : 'rgba(248, 250, 252, 0.45)';
      const innerLaserColor =
        state.displayPosition > 2
          ? '#FB7185'
          : state.displayPosition < -2
            ? '#60A5FA'
            : '#E2E8F0';

      // Wide outer laser aura
      const auraGrad = ctx.createLinearGradient(0, clashY - 46, 0, clashY + 46);
      auraGrad.addColorStop(0, 'rgba(0,0,0,0)');
      auraGrad.addColorStop(0.5, outerAuraColor);
      auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(0, clashY - 46, width, 92);

      // Tight inner plasma halo
      const haloGrad = ctx.createLinearGradient(0, clashY - 14, 0, clashY + 14);
      haloGrad.addColorStop(0, 'rgba(255,255,255,0)');
      haloGrad.addColorStop(0.5, innerLaserColor);
      haloGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = haloGrad;
      ctx.fillRect(0, clashY - 14, width, 28);

      // Hot white laser core
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, clashY - 3, width, 6);

      // Left & Right Laser Emitter Nozzles anchored at clashY
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, clashY - 12);
      ctx.lineTo(18, clashY);
      ctx.lineTo(0, clashY + 12);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(width, clashY - 12);
      ctx.lineTo(width - 18, clashY);
      ctx.lineTo(width, clashY + 12);
      ctx.closePath();
      ctx.fill();

      // 6. Update & draw pooled impact shockwaves
      let hasActiveParticles = false;
      for (let i = 0; i < MAX_RINGS; i++) {
        const r = rings[i];
        if (!r.active) continue;
        r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 11);
        r.alpha -= dt * (r.blocked ? 2.8 : 2.2);
        if (r.alpha <= 0.02) {
          r.active = false;
          continue;
        }
        hasActiveParticles = true;
        ctx.save();
        ctx.globalAlpha = Math.max(0, r.alpha);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.blocked ? 3 : 2.5;
        if (r.blocked) {
          ctx.setLineDash([6, 5]);
        }
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 7. Update & draw pooled clash sparks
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
        s.vx *= 0.94;
        s.vy *= 0.94;

        const alpha = s.life / s.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size * 2.2);
        ctx.restore();
      }

      // 8. Final-5s urgency edge frame pulse
      if (state.isUrgent) {
        const pulse = 0.25 + 0.2 * Math.sin(now * 0.015);
        ctx.strokeStyle = `rgba(245, 158, 11, ${pulse.toFixed(3)})`;
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, width - 10, height - 10);
      }

      const posChanged = Math.abs(state.displayPosition - lastRenderedPos) > 0.01;
      const koChanged = state.koEnabled !== lastRenderedKo;
      lastRenderedPos = state.displayPosition;
      lastRenderedKo = state.koEnabled;

      if (
        hasActiveParticles ||
        state.isUrgent ||
        state.pendingImpacts.length > 0 ||
        posChanged ||
        koChanged
      ) {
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
      lastRenderedPos = NaN;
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
      className="fixed inset-0 z-0 pointer-events-none"
      aria-hidden="true"
    />
  );
}
