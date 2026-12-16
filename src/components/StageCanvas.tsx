import { useEffect, useRef, type MutableRefObject } from 'react';
import {
  PAL,
  TEAM,
  drawAthlete,
  drawCheerleader,
  drawMudBubbles,
  drawMudPit,
  drawReferee,
  makeRng,
  outlinedText,
  px,
  speechBubble,
  type CheerMood,
  type Ctx,
  type EyeKind,
  type HairStyle,
  type MouthKind,
  type RefereePose,
} from '../game/pixelArt';
import type { GamePhase, PlayerId } from '../game/types';

export interface StageTeamState {
  pressed: boolean;
  cpm: number;
  lastPressAtMs: number;
  lastReleaseAtMs: number;
  lastBlockedAtMs: number;
}

export interface StageSharedState {
  phase: GamePhase;
  preStartRemainingMs: number;
  remainingMs: number;
  displayPosition: number; // -100..+100 (+100 = red/top wins, pulls left)
  koEnabled: boolean;
  teams: Record<PlayerId, StageTeamState>;
  winner: PlayerId | 'draw' | null;
  startedAtMs: number;
  endedAtMs: number;
  pendingPulls: PlayerId[];
  requestDraw: () => void;
}

interface StageCanvasProps {
  sharedRef: MutableRefObject<StageSharedState>;
}

interface Particle {
  active: boolean;
  kind: 'dust' | 'mud' | 'steam' | 'sweat' | 'confetti';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

interface EnergyOrb {
  active: boolean;
  team: PlayerId;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
}

interface AthleteAnim {
  lean: number;
  pulse: number;
  pendingStaggerAt: number;
}

const MAX_PARTICLES = 120;
const MAX_ORBS = 20;

const ROSTER: readonly {
  team: PlayerId;
  slot: 'front' | 'back';
  hair: HairStyle;
  hairColor: string;
}[] = [
  { team: 'top', slot: 'back', hair: 'spiky', hairColor: PAL.hairBlack },
  { team: 'top', slot: 'front', hair: 'pompadour', hairColor: PAL.hairBlack },
  { team: 'bottom', slot: 'back', hair: 'short', hairColor: PAL.hairBlack },
  { team: 'bottom', slot: 'front', hair: 'messy', hairColor: PAL.hairBrown },
];

/**
 * Pre-render the static 16-bit sports-day background (sky bands, trees, fence,
 * low brick wall with center referee gap, grass strip, red clay track, chalk
 * lines, and central mud puddle) onto an offscreen pixel buffer.
 */
function renderBackground(
  ctx: Ctx,
  W: number,
  H: number,
  gy: number,
  winOff: number,
): void {
  const cx = Math.round(W / 2);
  const horizon = Math.round(H * 0.42);
  const wallTop = horizon + 12;
  const wallBot = horizon + 23;
  const grassBot = gy - 11;

  // 1. Sky gradient bands with 2x2 pixel checkerboard dithering
  const skyBands = ['#4ba9f5', '#68beff', '#8cd4ff', '#b8e8ff'];
  const bandH = Math.max(4, Math.ceil((horizon + 14) / skyBands.length));
  for (let i = 0; i < skyBands.length; i++) {
    const y0 = i * bandH;
    px(ctx, 0, y0, W, bandH + 2, skyBands[i]);
    if (i > 0) {
      ctx.fillStyle = skyBands[i];
      for (let dy = -2; dy < 0; dy++) {
        const y = y0 + dy;
        if (y < 0) continue;
        for (let x = (dy & 1) === 0 ? 0 : 1; x < W; x += 2) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  // 2. Simple schoolyard treeline behind the fence (no tall buildings)
  const rng = makeRng(202604);
  for (let x = -6; x < W + 10; x += 14) {
    // Keep a gentle dip near center sky so the referee silhouette stays extra clean
    const distCenter = Math.abs(x - cx);
    const r = distCenter < 28 ? 7 + Math.floor(rng() * 3) : 10 + Math.floor(rng() * 5);
    const ty = wallTop - 4 - Math.floor(rng() * 3);
    // outline
    px(ctx, x - r + 2, ty - r, r * 2 - 4, r + 6, PAL.ink);
    px(ctx, x - r, ty - r + 2, r * 2, r + 4, PAL.ink);
    // dark green base
    px(ctx, x - r + 2, ty - r + 1, r * 2 - 4, r + 4, '#2c7733');
    px(ctx, x - r + 1, ty - r + 2, r * 2 - 2, r + 3, '#2c7733');
    // mid green canopy
    px(ctx, x - r + 2, ty - r + 1, r * 2 - 5, Math.max(3, r - 2), '#469e43');
    // sunlit highlight
    px(ctx, x - r + 3, ty - r + 2, Math.max(3, r - 3), 3, '#72c95b');
  }

  // 3. Chain-link fence behind wall
  const fenceTop = wallTop - 7;
  px(ctx, 0, fenceTop, W, 1, '#6f7c8c');
  for (let x = 0; x < W; x += 4) {
    px(ctx, x, fenceTop, 1, wallTop - fenceTop, x % 16 === 0 ? '#6f7c8c' : '#a8b5c4');
  }
  for (let y = fenceTop + 2; y < wallTop; y += 3) {
    px(ctx, 0, y, W, 1, '#98a6b5');
  }

  // 5. Grass verge strip (also fills the center gateway behind the referee cleanly)
  px(ctx, 0, wallTop + 3, W, Math.max(4, grassBot - (wallTop + 3)), '#58b343');
  px(ctx, 0, wallBot + 1, W, 2, '#418f31');
  for (let x = 2; x < W; x += 6) {
    const gyOff = Math.floor(rng() * Math.max(1, grassBot - wallBot - 3));
    px(ctx, x, wallBot + 3 + gyOff, 2, 1, '#78cf59');
  }

  // 4. Low brick wall with center opening behind the referee (drawn over grass)
  const gapHalf = 22;
  const drawWallSegment = (sx: number, sw: number) => {
    if (sw <= 0) return;
    // concrete cap
    px(ctx, sx, wallTop - 1, sw, 1, PAL.ink);
    px(ctx, sx, wallTop, sw, 2, '#dfe4ec');
    px(ctx, sx, wallTop + 2, sw, 1, PAL.ink);
    // brick body
    const bh = wallBot - (wallTop + 3);
    px(ctx, sx, wallTop + 3, sw, bh, '#b65b41');
    for (let row = 0; row < bh; row += 3) {
      const y = wallTop + 3 + row;
      px(ctx, sx, y, sw, 1, '#e4cfc0'); // horizontal mortar
      const offset = (row / 3) % 2 === 0 ? 0 : 4;
      for (let bx = sx + offset; bx < sx + sw; bx += 8) {
        px(ctx, bx, y, 1, Math.min(3, wallBot - y), '#e4cfc0');
        if (bx + 2 < sx + sw && y + 1 < wallBot) {
          px(ctx, bx + 1, y + 1, Math.min(5, sx + sw - bx - 1), 1, (bx + row) % 16 === 0 ? '#cc7152' : '#9c4530');
        }
      }
    }
    px(ctx, sx, wallBot, sw, 1, PAL.ink);
  };
  drawWallSegment(0, Math.max(0, cx - gapHalf));
  drawWallSegment(cx + gapHalf, Math.max(0, W - (cx + gapHalf)));
  // Gate pillars flanking the center opening
  for (const pxX of [cx - gapHalf - 2, cx + gapHalf]) {
    px(ctx, pxX, wallTop - 2, 3, wallBot - wallTop + 3, PAL.ink);
    px(ctx, pxX + 1, wallTop - 1, 1, wallBot - wallTop + 1, '#eef0f6');
  }

  // Track curb border
  px(ctx, 0, grassBot, W, 1, PAL.ink);
  px(ctx, 0, grassBot + 1, W, 2, '#eef0f6');
  px(ctx, 0, grassBot + 3, W, 1, '#a9744d');

  // 6. Red clay sports-day ground with seeded pixel texture
  const groundTop = grassBot + 3;
  px(ctx, 0, groundTop, W, H - groundTop, '#d6824e');
  px(ctx, 0, gy + 5, W, H - (gy + 5), '#c26e3c');
  for (let i = 0; i < Math.floor((W * (H - groundTop)) / 24); i++) {
    const nx = Math.floor(rng() * W);
    const ny = groundTop + Math.floor(rng() * Math.max(1, H - groundTop));
    const pick = rng();
    px(ctx, nx, ny, pick > 0.7 ? 2 : 1, 1, pick > 0.5 ? '#e59a66' : '#b25e31');
  }

  // Horizontal subtle chalk track border near bottom
  px(ctx, 0, Math.min(H - 3, gy + 12), W, 1, 'rgba(255,255,255,0.45)');

  // 7. Chalk victory lines (dashed) + center line
  const lineTop = groundTop + 2;
  const lineH = Math.max(8, H - lineTop - 2);
  // Center white line
  px(ctx, cx, lineTop, 2, lineH, '#f5f5f8');
  // Red KO line (left) and Blue KO line (right)
  for (let y = lineTop; y < lineTop + lineH; y += 4) {
    px(ctx, cx - winOff, y, 2, 2, '#ff9a9e');
    px(ctx, cx + winOff - 1, y, 2, 2, '#9ec5ff');
  }

  // 8. Center mud pit (unmistakable deep wet bubbling mud hole!)
  drawMudPit(ctx, cx, gy, W < 240);
}

/** Draw puffy pixel cloud. */
function drawCloud(ctx: Ctx, x: number, y: number): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  px(ctx, rx + 4, ry, 10, 2, PAL.white);
  px(ctx, rx + 1, ry + 2, 17, 3, PAL.white);
  px(ctx, rx, ry + 4, 20, 3, PAL.white);
  px(ctx, rx + 1, ry + 6, 18, 1, '#d7eefc');
}

/** Draw festive sports-day triangular pennants in the top left & right sky corners. */
function drawBunting(ctx: Ctx, W: number, t: number): void {
  const colors = [TEAM.top.main, PAL.gold, TEAM.bottom.main, PAL.white];
  const drawStrand = (side: -1 | 1) => {
    const span = Math.min(64, Math.floor(W * 0.28));
    for (let i = 0; i < span; i++) {
      const sx = side < 0 ? i : W - 1 - i;
      const sag = Math.round((1 - i / span) * 10);
      px(ctx, sx, 2 + sag, 1, 1, PAL.ink);
      if (i > 4 && i % 9 === 0 && i < span - 4) {
        const col = colors[(Math.floor(i / 9) + (side < 0 ? 0 : 2)) % colors.length];
        const flutter = Math.round(Math.sin(t * 5 + i) * 0.6);
        px(ctx, sx - 2, 3 + sag, 5, 1, PAL.ink);
        px(ctx, sx - 1, 4 + sag, 3, 2, col);
        px(ctx, sx + flutter, 6 + sag, 1, 2, col);
      }
    }
  };
  drawStrand(-1);
  drawStrand(1);
}

/** Draw braided tug-of-war rope + center ribbon flag. */
function drawRope(
  ctx: Ctx,
  x0: number,
  x1: number,
  y: number,
  ribbonX: number,
  sag: number,
  t: number,
): void {
  const left = Math.round(Math.min(x0, x1));
  const right = Math.round(Math.max(x0, x1));
  const len = Math.max(1, right - left);
  for (let x = left; x <= right; x++) {
    const u = (x - left) / len;
    const dy = Math.round(Math.sin(u * Math.PI) * sag);
    const ry = Math.round(y) + dy;
    px(ctx, x, ry - 2, 1, 1, PAL.ink);
    px(ctx, x, ry - 1, 1, 2, (x & 3) < 2 ? PAL.rope : PAL.ropeDark);
    px(ctx, x, ry + 1, 1, 1, PAL.ink);
  }
  // Center cloth ribbon marker
  const rx = Math.round(ribbonX);
  const ru = Math.max(0, Math.min(1, (rx - left) / len));
  const rby = Math.round(y + Math.sin(ru * Math.PI) * sag);
  const sway = Math.round(Math.sin(t * 10) * 1);
  px(ctx, rx - 2, rby - 2, 5, 4, PAL.ink);
  px(ctx, rx - 1, rby - 1, 3, 2, PAL.gold);
  // Hanging pennant tails
  px(ctx, rx - 1 + sway, rby + 2, 3, 5, PAL.ink);
  px(ctx, rx + sway, rby + 2, 1, 4, TEAM.top.main);
}

export function StageCanvas({ sharedRef }: StageCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const mainCtx = canvas.getContext('2d');
    if (!mainCtx) return;

    const buf = document.createElement('canvas');
    const bctx = buf.getContext('2d');
    if (!bctx) return;

    const bgBuf = document.createElement('canvas');
    const bgCtx = bgBuf.getContext('2d');
    if (!bgCtx) return;

    let W = 240;
    let H = 136;
    let devW = 480;
    let devH = 272;
    let gy = Math.round(H * 0.8);
    let winOff = 22;

    const particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      kind: 'dust',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.4,
      size: 2,
      color: PAL.white,
      gravity: 0,
    }));
    let pCursor = 0;

    const orbs: EnergyOrb[] = Array.from({ length: MAX_ORBS }, () => ({
      active: false,
      team: 'top',
      sx: 0,
      sy: 0,
      tx: 0,
      ty: 0,
      t: 0,
      dur: 0.16,
    }));
    let orbCursor = 0;

    const anims: Record<string, AthleteAnim> = {
      'top-front': { lean: 0, pulse: 0, pendingStaggerAt: -1 },
      'top-back': { lean: 0, pulse: 0, pendingStaggerAt: -1 },
      'bottom-front': { lean: 0, pulse: 0, pendingStaggerAt: -1 },
      'bottom-back': { lean: 0, pulse: 0, pendingStaggerAt: -1 },
    };

    let shakeMag = 0;
    let lastFinaleBurstAt = -1;
    let lastBangShakeAt = -1;
    let refLookX = 0;
    let clock = 0;
    let steamAcc = 0;
    let lastTime = performance.now();
    let lastIdleDraw = 0;
    let rafId = 0;

    const spawnParticle = (
      kind: Particle['kind'],
      x: number,
      y: number,
      vx: number,
      vy: number,
      maxLife: number,
      size: number,
      color: string,
      gravity: number,
    ) => {
      const p = particles[pCursor];
      pCursor = (pCursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.kind = kind;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.life = maxLife;
      p.maxLife = maxLife;
      p.size = size;
      p.color = color;
      p.gravity = gravity;
    };

    const spawnDust = (x: number, y: number, dir: 1 | -1, count: number) => {
      for (let i = 0; i < count; i++) {
        spawnParticle(
          'dust',
          x + (Math.random() - 0.5) * 6,
          y - 1 - Math.random() * 2,
          dir * (12 + Math.random() * 24),
          -(8 + Math.random() * 18),
          0.24 + Math.random() * 0.2,
          Math.random() > 0.45 ? 2 : 1,
          Math.random() > 0.4 ? '#f3d8b8' : '#e5b98a',
          38,
        );
      }
    };

    const spawnMudSplash = (cx: number, y: number) => {
      for (let i = 0; i < 24; i++) {
        const ang = -Math.PI * (0.12 + Math.random() * 0.76);
        const spd = 28 + Math.random() * 56;
        spawnParticle(
          'mud',
          cx + (Math.random() - 0.5) * 14,
          y - 1,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd,
          0.42 + Math.random() * 0.35,
          Math.random() > 0.35 ? 2 : 3,
          i % 3 === 0 ? PAL.mudLight : i % 3 === 1 ? PAL.mud : PAL.mudDark,
          140,
        );
      }
    };

    const spawnConfetti = (centerX: number) => {
      const colors = [TEAM.top.main, TEAM.bottom.main, PAL.gold, PAL.white, '#66e07a'];
      for (let i = 0; i < 34; i++) {
        spawnParticle(
          'confetti',
          centerX + (Math.random() - 0.5) * 80,
          6 + Math.random() * 14,
          (Math.random() - 0.5) * 28,
          10 + Math.random() * 20,
          1.2 + Math.random() * 1.1,
          Math.random() > 0.5 ? 2 : 1,
          colors[i % colors.length],
          18,
        );
      }
    };

    const spawnOrb = (team: PlayerId, targetX: number, targetY: number) => {
      const o = orbs[orbCursor];
      orbCursor = (orbCursor + 1) % MAX_ORBS;
      o.active = true;
      o.team = team;
      o.sx = team === 'top' ? Math.round(W * 0.32) : Math.round(W * 0.68);
      o.sy = team === 'top' ? 2 : H - 2;
      o.tx = targetX;
      o.ty = targetY;
      o.t = 0;
      o.dur = 0.16;
    };

    const rebuildStaticBg = () => {
      const compact = W < 240;
      gy = Math.round(H * 0.81);
      winOff = compact ? 16 : 22;
      bgBuf.width = W;
      bgBuf.height = H;
      renderBackground(bgCtx, W, H, gy, winOff);
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const cssW = Math.max(120, Math.round(rect.width));
      const cssH = Math.max(96, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      devW = Math.max(1, Math.round(cssW * dpr));
      devH = Math.max(1, Math.round(cssH * dpr));

      const scale = Math.max(1, Math.floor(Math.min(devH / 106, devW / 184)));
      W = Math.max(180, Math.ceil(devW / scale));
      H = Math.max(106, Math.ceil(devH / scale));

      buf.width = W;
      buf.height = H;
      canvas.width = devW;
      canvas.height = devH;
      rebuildStaticBg();
    };

    // Re-draw once the Cubic 11 pixel font finishes loading so speech bubbles are crisp
    if (typeof document !== 'undefined' && document.fonts) {
      void document.fonts.load('12px Cubic11').catch(() => {});
    }

    const draw = (now: number) => {
      const st = sharedRef.current;
      const isFinale =
        st.phase === 'gameover' && st.endedAtMs > 0 && now - st.endedAtMs < 3200;
      const isActive =
        st.phase === 'playing' || st.phase === 'countdown' || isFinale;

      // Throttle gently when idle (title, paused, late gameover)
      if (!isActive && now - lastIdleDraw < 75) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      lastIdleDraw = now;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      clock += dt;

      const cx = Math.round(W / 2);
      const compact = W < 240;
      const frontOff = compact ? 21 : 26;
      const backOff = compact ? 39 : 50;
      const ropeY = gy - 13;
      const refGy = gy - 10;
      const ropeShift = (-st.displayPosition / 100) * winOff;

      // Trigger BANG shake right when match launches
      if (st.phase === 'playing' && st.startedAtMs > 0 && st.startedAtMs !== lastBangShakeAt) {
        lastBangShakeAt = st.startedAtMs;
        shakeMag = Math.max(shakeMag, 2.2);
      }

      // Consume pending pulls -> orbs + dust + recoil pulse + subtle shake
      while (st.pendingPulls.length > 0) {
        const team = st.pendingPulls.pop()!;
        const frontKey = `${team}-front`;
        const backKey = `${team}-back`;
        anims[frontKey].pulse = 1;
        anims[backKey].pendingStaggerAt = now + 40;

        const f: 1 | -1 = team === 'top' ? 1 : -1;
        const fx = cx - f * frontOff + ropeShift;
        spawnOrb(team, fx, ropeY - 4);
        spawnDust(fx + f * 6, gy, f, st.teams[team].cpm >= 250 ? 4 : 2);
        if (st.teams[team].cpm >= 250) {
          shakeMag = Math.max(shakeMag, 1.3);
        }
      }

      // Fire staggered recoil on back teammates
      for (const team of ['top', 'bottom'] as const) {
        const ba = anims[`${team}-back`];
        if (ba.pendingStaggerAt > 0 && now >= ba.pendingStaggerAt) {
          ba.pendingStaggerAt = -1;
          ba.pulse = 0.9;
        }
      }

      // Finale timing
      const elapsedEnd =
        st.phase === 'gameover' && st.endedAtMs > 0 ? (now - st.endedAtMs) / 1000 : 0;
      const finaleDropped = st.phase === 'gameover' && elapsedEnd >= 0.35;

      if (finaleDropped && st.endedAtMs !== lastFinaleBurstAt) {
        lastFinaleBurstAt = st.endedAtMs;
        if (st.winner === 'top' || st.winner === 'bottom') {
          spawnMudSplash(cx, gy);
          spawnConfetti(st.winner === 'top' ? Math.round(W * 0.28) : Math.round(W * 0.72));
          shakeMag = 2.6;
        }
      }

      // Smooth referee eye tracking
      const targetLook =
        st.phase === 'gameover' && st.winner === 'top'
          ? -1
          : st.phase === 'gameover' && st.winner === 'bottom'
            ? 1
            : Math.max(-1, Math.min(1, -st.displayPosition / 65));
      refLookX += (targetLook - refLookX) * (1 - Math.exp(-dt * 10));

      // Update athlete leans & pulses
      for (const member of ROSTER) {
        const key = `${member.team}-${member.slot}`;
        const anim = anims[key];
        const ts = st.teams[member.team];
        let targetLean = 0.14;

        if (st.phase === 'title') {
          targetLean = 0.12 + Math.sin(clock * 2.4 + (member.team === 'top' ? 0 : 1.5)) * 0.06;
        } else if (st.phase === 'countdown') {
          targetLean = st.preStartRemainingMs <= 1000 ? 0.54 : 0.28;
        } else if (st.phase === 'playing') {
          const sincePress = ts.lastPressAtMs > 0 ? now - ts.lastPressAtMs : 9999;
          const sinceRelease = ts.lastReleaseAtMs > 0 ? now - ts.lastReleaseAtMs : 9999;
          const staggerOffset = member.slot === 'back' ? 40 : 0;
          const effectiveSincePress = sincePress - staggerOffset;

          const fastTapping = ts.cpm >= 150 && sincePress < 400;
          const followThrough = sinceRelease < 80;
          const freshPress = effectiveSincePress >= 0 && effectiveSincePress < 150;

          if (ts.pressed || followThrough) {
            targetLean = 1.0;
          } else if (fastTapping) {
            targetLean = 0.82;
          } else if (freshPress) {
            targetLean = 0.7;
          } else {
            // Stand up cleanly to re-grip!
            targetLean = 0.06;
          }
        } else if (st.phase === 'paused') {
          targetLean = anim.lean;
        } else if (st.phase === 'gameover') {
          targetLean = st.winner === member.team ? 0.95 : 0.2;
        }

        const springRate = member.slot === 'front' ? 28 : 22;
        anim.lean += (targetLean - anim.lean) * (1 - Math.exp(-dt * springRate));
        anim.pulse = Math.max(0, anim.pulse - dt * 8.5);
      }

      // Fever steam emission
      steamAcc += dt;
      if (st.phase === 'playing' && steamAcc >= 0.09) {
        steamAcc = 0;
        for (const team of ['top', 'bottom'] as const) {
          if (st.teams[team].cpm >= 250 && anims[`${team}-front`].lean > 0.45) {
            const f: 1 | -1 = team === 'top' ? 1 : -1;
            const hx = cx - f * frontOff + ropeShift - f * 5;
            spawnParticle(
              'steam',
              hx + (Math.random() - 0.5) * 8,
              gy - 34,
              (Math.random() - 0.5) * 8,
              -(14 + Math.random() * 12),
              0.38,
              Math.random() > 0.5 ? 3 : 2,
              PAL.white,
              -8,
            );
          }
        }
      }

      // Update particles & orbs
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'confetti') {
          p.x += Math.sin(clock * 8 + i) * 14 * dt;
        }
        if ((p.kind === 'mud' || p.kind === 'dust') && p.y > gy + 2) {
          p.y = gy + 2;
          p.vx *= 0.4;
          p.vy = 0;
        }
      }

      for (let i = 0; i < MAX_ORBS; i++) {
        const o = orbs[i];
        if (!o.active) continue;
        o.t += dt;
        if (o.t >= o.dur) {
          o.active = false;
          const col = o.team === 'top' ? TEAM.top.light : TEAM.bottom.light;
          for (let k = 0; k < 3; k++) {
            spawnParticle(
              'dust',
              o.tx,
              o.ty,
              (Math.random() - 0.5) * 32,
              (Math.random() - 0.5) * 32,
              0.18,
              2,
              k === 0 ? PAL.gold : col,
              0,
            );
          }
        }
      }

      // Camera shake decay
      shakeMag = Math.max(0, shakeMag - dt * 11);
      const sx = shakeMag > 0.2 ? Math.round((Math.random() - 0.5) * 2 * shakeMag) : 0;
      const sy = shakeMag > 0.2 ? Math.round((Math.random() - 0.5) * 2 * shakeMag) : 0;

      /* ---------------- DRAW LOW-RES PIXEL STAGE ---------------- */
      bctx.save();
      bctx.clearRect(0, 0, W, H);
      bctx.translate(sx, sy);

      // 1. Static background + live bubbling center mud pit
      bctx.drawImage(bgBuf, 0, 0);
      drawMudBubbles(bctx, cx, gy, compact, clock);

      // 2. Drifting pixel clouds & corner bunting
      const c1 = ((clock * 2.2) % (W + 30)) - 20;
      const c2 = ((clock * 1.4 + W * 0.45) % (W + 30)) - 20;
      const c3 = ((clock * 1.8 + W * 0.8) % (W + 30)) - 20;
      drawCloud(bctx, c1, 8);
      drawCloud(bctx, c2, 16);
      drawCloud(bctx, c3, 10);
      drawBunting(bctx, W, clock);

      // 3. Cheerleaders (sailor uniform, left = Red, right = Blue)
      const cheerOffset = compact ? Math.min(cx - 16, 76) : Math.min(cx - 20, 108);
      const cheerLeftX = Math.max(16, cx - cheerOffset);
      const cheerRightX = Math.min(W - 16, cx + cheerOffset);
      const cheerMoodFor = (team: PlayerId): CheerMood => {
        if (st.phase === 'gameover') {
          if (st.winner === 'draw') return 'idle';
          return st.winner === team ? 'excited' : 'sad';
        }
        if (st.phase === 'countdown') return 'happy';
        if (st.phase === 'playing') {
          const advantage = team === 'top' ? st.displayPosition : -st.displayPosition;
          if (st.teams[team].cpm >= 220 || advantage >= 20) return 'excited';
          if (advantage <= -18) return 'panic';
          if (st.teams[team].pressed || advantage > 0) return 'happy';
        }
        return 'idle';
      };
      drawCheerleader(bctx, cheerLeftX, gy - 8, 'top', cheerMoodFor('top'), clock, 0);
      drawCheerleader(bctx, cheerRightX, gy - 8, 'bottom', cheerMoodFor('bottom'), clock, 0.7);

      // 4. Center Referee
      let refPose: RefereePose = 'hips';
      let bubbleText: string | null = null;
      let bubbleAccent: string = PAL.gold;
      const sinceStart = st.startedAtMs > 0 ? now - st.startedAtMs : 9999;

      if (st.phase === 'countdown') {
        if (st.preStartRemainingMs > 1000) {
          refPose = 'hips';
          bubbleText = '各就各位';
          bubbleAccent = PAL.gold;
        } else {
          refPose = 'gunUp';
          bubbleText = '預備——';
          bubbleAccent = '#ff5733';
        }
      } else if (st.phase === 'playing') {
        if (sinceStart < 450) {
          refPose = 'bang';
        } else {
          refPose = 'hips';
        }
      } else if (st.phase === 'gameover') {
        if (!finaleDropped) {
          refPose = 'whistle';
        } else if (st.winner === 'top') {
          refPose = 'point';
          bubbleText = '紅隊勝！';
          bubbleAccent = TEAM.top.main;
        } else if (st.winner === 'bottom') {
          refPose = 'point';
          bubbleText = '藍隊勝！';
          bubbleAccent = TEAM.bottom.main;
        } else {
          refPose = 'cross';
          bubbleText = '平手！';
          bubbleAccent = PAL.gold;
        }
      }

      drawReferee(bctx, {
        x: cx,
        gy: refGy,
        pose: refPose,
        t: clock,
        lookX: refLookX,
        pointDir: st.winner === 'bottom' ? 1 : -1,
        flagColor: st.winner === 'bottom' ? TEAM.bottom.main : TEAM.top.main,
        sweat:
          st.phase === 'playing' &&
          (Math.abs(st.displayPosition) > 62 ||
            (st.teams.top.cpm >= 250 && st.teams.bottom.cpm >= 250)),
      });

      // 5. Build specs for all 4 athletes
      const athleteSpecs = ROSTER.map((m, idx) => {
        const f: 1 | -1 = m.team === 'top' ? 1 : -1;
        const baseOff = m.slot === 'front' ? frontOff : backOff;
        const anim = anims[`${m.team}-${m.slot}`];
        const ts = st.teams[m.team];

        let ax = cx - f * baseOff + ropeShift;
        let pose: 'rope' | 'sit' | 'jump' = 'rope';
        let jump = 0;
        let skid = false;
        let eye: EyeKind = 'ready';
        let mouth: MouthKind = 'omega';
        let anger = false;
        let sweat = false;
        let alert = false;
        let mud = false;
        let stars = false;
        let tremble = 0;

        const isBlocked =
          ts.lastBlockedAtMs > 0 && now - ts.lastBlockedAtMs < 420;
        const isLosingHard =
          st.phase === 'playing' &&
          (m.team === 'top' ? st.displayPosition < -18 : st.displayPosition > 18);
        const isFever =
          st.phase === 'playing' && ts.cpm >= 250 && anim.lean > 0.45;

        if (st.phase === 'gameover') {
          if (st.winner === 'draw') {
            pose = 'sit';
            eye = 'tired';
            mouth = 'flat';
            sweat = true;
          } else if (st.winner === m.team) {
            if (finaleDropped) {
              if (m.slot === 'front') ax += f * 3;
              if (compact && m.slot === 'back') ax -= f * 2;
              pose = 'jump';
              jump = Math.abs(Math.sin((elapsedEnd - 0.35) * 8.5 + idx * 0.9));
              eye = 'happy';
              mouth = 'happy';
            } else {
              pose = 'rope';
              eye = 'angry';
              mouth = 'grit';
            }
          } else {
            // Losing team: yanked then dumped into the mud puddle!
            if (!finaleDropped) {
              const yankT = Math.min(1, elapsedEnd / 0.35);
              ax += f * Math.round(yankT * 10);
              pose = 'rope';
              skid = true;
              eye = 'shock';
              mouth = 'open';
            } else {
              const slideT = Math.min(1, (elapsedEnd - 0.35) / 0.25);
              const mudTarget = cx - f * (m.slot === 'front' ? 4 : 18);
              ax = ax + (mudTarget - ax) * slideT;
              pose = 'sit';
              eye = m.slot === 'front' ? 'spiral' : 'cross';
              mouth = m.slot === 'front' ? 'open' : 'flat';
              mud = true;
              stars = true;
            }
          }
        } else if (isBlocked) {
          // Priority 2: Blocked (unreleased multi-tap / false start)
          eye = 'blocked';
          mouth = 'flat';
          sweat = true;
          alert = true;
          tremble = Math.round(Math.sin(clock * 60) * 1.4);
        } else if (isLosingHard) {
          // Priority 3: Skidding toward the mud pit!
          skid = true;
          if (m.slot === 'front') {
            eye = 'tears';
            mouth = 'open';
          } else {
            eye = 'shock';
            mouth = 'shout';
            sweat = true;
          }
        } else if (isFever) {
          // Priority 4: High-speed Fever!
          eye = 'fever';
          mouth = 'grit';
          anger = true;
        } else if (st.phase === 'playing' && anim.lean > 0.45) {
          // Priority 5: Pulling hard
          eye = m.slot === 'front' ? 'angry' : 'squeeze';
          mouth = 'grit';
        } else {
          // Priority 6: Standing / re-gripping / ready
          eye = 'ready';
          mouth = 'omega';
        }

        return {
          x: Math.round(ax),
          gy,
          f,
          team: m.team,
          hair: m.hair,
          hairColor: m.hairColor,
          pose,
          lean: anim.lean,
          pulse: anim.pulse,
          skid,
          jump,
          ropeY,
          eye,
          mouth,
          anger,
          sweat,
          alert,
          mud,
          stars,
          tremble,
          t: clock,
        };
      });

      // Draw all athlete bodies first
      for (const spec of athleteSpecs) {
        drawAthlete(bctx, spec, 'body');
      }
      if (finaleDropped && (st.winner === 'top' || st.winner === 'bottom')) {
        const fWin: 1 | -1 = st.winner === 'top' ? 1 : -1;
        const rip = Math.floor(clock * 8) % 2;
        const mudCx = cx + fWin * 8;
        px(bctx, mudCx - 10, gy - 1, 20, 3, PAL.mudDark);
        px(bctx, mudCx - 8, gy, 16, 2, PAL.mud);
        px(bctx, mudCx - 6 - rip, gy, 4, 1, '#b87e49');
        px(bctx, mudCx + 3 + rip, gy + 1, 4, 1, '#fff3d6');
      }

      // 6. Rope (taut during play; drops slackly onto the ground after finale drop)
      const ropeLeft = cx - backOff + ropeShift - 12;
      const ropeRight = cx + backOff + ropeShift + 12;
      if (finaleDropped) {
        drawRope(bctx, ropeLeft + 8, ropeRight - 8, gy - 2, cx + ropeShift, 2, clock);
      } else {
        const tension =
          st.phase === 'playing'
            ? Math.max(0, 1 - (st.teams.top.cpm + st.teams.bottom.cpm) / 360)
            : 0.7;
        const vib =
          st.phase === 'playing' && (st.teams.top.pressed || st.teams.bottom.pressed)
            ? Math.sin(clock * 48) * 0.6
            : 0;
        drawRope(
          bctx,
          ropeLeft,
          ropeRight,
          ropeY + vib,
          cx + ropeShift,
          tension * 2.5,
          clock,
        );
      }

      // 7. Front gripping arms & fists drawn OVER the rope
      for (const spec of athleteSpecs) {
        drawAthlete(bctx, spec, 'arms');
      }

      // 8. Energy orbs flying from top/bottom pad edges to their team
      for (let i = 0; i < MAX_ORBS; i++) {
        const o = orbs[i];
        if (!o.active) continue;
        const u = Math.min(1, o.t / o.dur);
        const ease = 1 - (1 - u) * (1 - u);
        const ox = o.sx + (o.tx - o.sx) * ease;
        const oy = o.sy + (o.ty - o.sy) * ease;
        const col = o.team === 'top' ? TEAM.top.main : TEAM.bottom.main;
        const light = o.team === 'top' ? TEAM.top.light : TEAM.bottom.light;
        // trailing pixel tail
        const pxPrev = o.sx + (o.tx - o.sx) * Math.max(0, ease - 0.16);
        const pyPrev = o.sy + (o.ty - o.sy) * Math.max(0, ease - 0.16);
        px(bctx, pxPrev - 1, pyPrev - 1, 3, 3, col);
        px(bctx, ox - 2, oy - 2, 5, 5, PAL.ink);
        px(bctx, ox - 1, oy - 1, 3, 3, col);
        px(bctx, ox, oy, 2, 2, light);
      }

      // 9. Particles (square pixels, no blurry alpha)
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particles[i];
        if (!p.active) continue;
        px(bctx, p.x, p.y, p.size, p.size, p.color);
      }

      // 10. Referee speech bubble & "BANG!" text on top of everything
      const refHeadTop = refGy - 7 - 13 - 14;
      if (st.phase === 'playing' && sinceStart < 450) {
        outlinedText(bctx, cx + 22, Math.max(4, refHeadTop - 22), 'BANG!', PAL.feverHot, 12);
      } else if (bubbleText) {
        const bubbleClearance = refPose === 'point' || refPose === 'gunUp' ? 16 : 5;
        speechBubble(bctx, cx, Math.max(19, refHeadTop - bubbleClearance), bubbleText, bubbleAccent);
      }

      bctx.restore();

      // Blit low-res pixel buffer crisply to display canvas
      mainCtx.imageSmoothingEnabled = false;
      mainCtx.clearRect(0, 0, devW, devH);
      mainCtx.drawImage(buf, 0, 0, W, H, 0, 0, devW, devH);

      rafId = requestAnimationFrame(draw);
    };

    sharedRef.current.requestDraw = () => {
      lastIdleDraw = 0;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      sharedRef.current.requestDraw = () => {};
    };
  }, [sharedRef]);

  return (
    <div
      ref={containerRef}
      data-testid="pixel-stage"
      className="relative w-full h-full overflow-hidden bg-[#4ba9f5]"
    >
      <canvas
        ref={canvasRef}
        className="block w-full h-full"
        style={{ imageRendering: 'pixelated' }}
        aria-label="熱血運動會拔河主舞台"
      />
    </div>
  );
}
