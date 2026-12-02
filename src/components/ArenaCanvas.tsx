import { useEffect, useRef } from 'react';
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
  sharedRef: React.MutableRefObject<ArenaCanvasSharedState>;
}

const MAX_RINGS = 28;
const MAX_SPARKS = 84;

/**
 * Clean sports-stadium atmospheric backdrop for the main tap arena.
 * Replaces the former sci-fi laser beam with momentum-reactive team glows,
 * fever speed streaks, and crisp tap shockwaves / festive sparks.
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
    let animClock = 0;
    let lastRenderedPos = NaN;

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
      r.radius = blocked ? 14 : 22;
      r.maxRadius = blocked ? 66 : Math.min(width, height) * 0.22;
      r.alpha = blocked ? 0.88 : 0.72;
      r.blocked = blocked;
      r.color = blocked
        ? '#F59E0B'
        : player === 'top'
          ? '#FB7185'
          : '#60A5FA';
    };

    const spawnTapBurst = (
      x: number,
      y: number,
      player: PlayerId,
      isFever: boolean,
    ) => {
      const pullDir = player === 'top' ? -1 : 1;
      const palette =
        player === 'top'
          ? ['#FDA4AF', '#F43F5E', '#FEF08A', '#FFFFFF']
          : ['#93C5FD', '#3B82F6', '#FEF08A', '#FFFFFF'];
      const count = isFever ? 10 : 6;
      for (let i = 0; i < count; i++) {
        const s = sparks[sparkCursor];
        sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
        s.active = true;
        s.x = x + (Math.random() - 0.5) * 44;
        s.y = y + (Math.random() - 0.5) * 16;
        s.vx = (Math.random() - 0.5) * 190;
        s.vy = pullDir * (90 + Math.random() * 210);
        s.maxLife = 0.24 + Math.random() * 0.22;
        s.life = s.maxLife;
        s.size = isFever ? 3 + Math.random() * 3 : 2 + Math.random() * 2.5;
        s.color = palette[i % palette.length];
      }
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      animClock += dt;

      const state = sharedRef.current;
      const midY = Math.round(height * 0.5);
      const redMomentum = Math.max(0, state.displayPosition / 100);
      const blueMomentum = Math.max(0, -state.displayPosition / 100);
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

      // 1. Clean Red Top Stadium Half (brightens smoothly when Red leads or hits Fever)
      const topIntensity = Math.min(1, 0.25 + redMomentum * 0.55 + (redFever ? 0.2 : 0));
      const topGrad = ctx.createLinearGradient(0, 0, 0, midY);
      topGrad.addColorStop(0, '#1C070E');
      topGrad.addColorStop(0.65, `rgba(118, 16, 46, ${(0.48 + topIntensity * 0.35).toFixed(3)})`);
      topGrad.addColorStop(1, '#141720');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, width, midY);

      // 2. Clean Blue Bottom Stadium Half (brightens smoothly when Blue leads or hits Fever)
      const botIntensity = Math.min(1, 0.25 + blueMomentum * 0.55 + (blueFever ? 0.2 : 0));
      const botGrad = ctx.createLinearGradient(0, midY, 0, height);
      botGrad.addColorStop(0, '#141720');
      botGrad.addColorStop(0.35, `rgba(22, 58, 138, ${(0.48 + botIntensity * 0.35).toFixed(3)})`);
      botGrad.addColorStop(1, '#071024');
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, midY, width, height - midY);

      // 3. Subtle Stadium Field Yard-Line Stripes (replaces laser rails)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) {
        if (i === 4) continue;
        const sy = Math.round((height * i) / 8);
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(width, sy);
        ctx.stroke();
      }

      // 4. High-Speed Fever Energy Streaks on Red/Blue halves when CPM >= 250
      if (redFever) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.22)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 7; i++) {
          const sx = ((i * 0.14 + 0.07) * width) % width;
          const offset = ((animClock * 420 + i * 73) % (midY + 80)) - 80;
          const sy = midY - offset;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy - 54);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (blueFever) {
        ctx.save();
        ctx.strokeStyle = 'rgba(96, 165, 250, 0.22)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 7; i++) {
          const sx = ((i * 0.14 + 0.1) * width) % width;
          const offset = ((animClock * 420 + i * 73) % (midY + 80)) - 80;
          const sy = midY + offset;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy + 54);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. Update & draw pooled tap shockwaves
      let hasActiveParticles = false;
      for (let i = 0; i < MAX_RINGS; i++) {
        const r = rings[i];
        if (!r.active) continue;
        r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 11);
        r.alpha -= dt * (r.blocked ? 2.8 : 2.3);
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

      // 6. Update & draw pooled festive tap burst sparks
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
        ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size * 2);
        ctx.restore();
      }

      // 7. Final-10s urgency edge frame pulse
      if (state.isUrgent) {
        const pulse = 0.22 + 0.18 * Math.sin(now * 0.014);
        ctx.strokeStyle = `rgba(245, 158, 11, ${pulse.toFixed(3)})`;
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, width - 8, height - 8);
      }

      const posChanged = Math.abs(state.displayPosition - lastRenderedPos) > 0.02;
      lastRenderedPos = state.displayPosition;

      if (
        hasActiveParticles ||
        state.isUrgent ||
        redFever ||
        blueFever ||
        state.pendingImpacts.length > 0 ||
        posChanged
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
