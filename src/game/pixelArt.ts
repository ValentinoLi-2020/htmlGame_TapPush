/**
 * 熱血運動會・像素美術工具箱 (Nekketsu Sports-Day Pixel Art Kit)
 *
 * Everything here draws onto a LOW-RESOLUTION buffer canvas using integer
 * coordinates only. The buffer is later scaled up with nearest-neighbour
 * sampling, so every "pixel" stays a crisp square on phones, tablets and desktops.
 *
 * - Zero external image assets: sprites are palette-indexed string patterns +
 *   small procedural shapes, so poses (lean / squash / skid) can be animated freely.
 * - Faces are kid-friendly kaomoji expressions built from Kunio-kun triangle eyes:
 *     ready ( ｀・ω・´ )   pull ( ◣皿◢ ) / ( ＞皿＜ )   fever ╬ + steam
 *     blocked ( °_° ; )!   skid ( T Д T ) / ( △ Д △ )
 *     KO (@ Д @) / (× _ ×)   victory ( ≧▽≦ )
 */
import type { PlayerId } from './types';

export type Ctx = CanvasRenderingContext2D;

export const PAL = {
  ink: '#16121e',
  white: '#ffffff',
  offWhite: '#eef0f6',
  band: '#c9cbd9',
  skin: '#f9c9a0',
  skinShade: '#e3a072',
  blush: '#ff8fa8',
  hairBlack: '#231d2e',
  hairBrown: '#8a4b25',
  tear: '#5fd0ff',
  tearLight: '#c4f1ff',
  mouth: '#c8243a',
  tongue: '#ff7f95',
  anger: '#ff2f3f',
  fever: '#ffb224',
  feverHot: '#ffe14d',
  rope: '#dcae6a',
  ropeDark: '#9c6d36',
  mud: '#6b4423',
  mudLight: '#8f5d31',
  mudDark: '#45291a',
  steel: '#c3c9d6',
  steelDark: '#6f7686',
  gold: '#ffd23f',
  shorts: '#f4f4f8',
  shortsShade: '#c9cad8',
} as const;

export const TEAM = {
  top: { main: '#e8383d', dark: '#a11d2a', light: '#ff8f86' },
  bottom: { main: '#2f6fe0', dark: '#1a3f99', light: '#8fc4ff' },
} as const;

/* ----------------------------------------------------------------------------
 * Primitives
 * ------------------------------------------------------------------------- */

export function px(ctx: Ctx, x: number, y: number, w: number, h: number, c: string): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Draw a palette-indexed pattern. '.' is transparent. */
export function pattern(
  ctx: Ctx,
  x: number,
  y: number,
  rows: readonly string[],
  colors: Record<string, string>,
  flip = false,
): void {
  const ox = Math.round(x);
  const oy = Math.round(y);
  let last = '';
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const w = row.length;
    for (let c = 0; c < w; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      const col = colors[ch];
      if (!col) continue;
      if (col !== last) {
        ctx.fillStyle = col;
        last = col;
      }
      ctx.fillRect(flip ? ox + (w - 1 - c) : ox + c, oy + r, 1, 1);
    }
  }
}

/** Integer Bresenham line stamped with a square brush of size t. */
export function line(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  t: number,
  c: string,
): void {
  let ax = Math.round(x0);
  let ay = Math.round(y0);
  const bx = Math.round(x1);
  const by = Math.round(y1);
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  const half = Math.floor(t / 2);
  ctx.fillStyle = c;
  for (let guard = 0; guard < 512; guard++) {
    ctx.fillRect(ax - half, ay - half, t, t);
    if (ax === bx && ay === by) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ax += sx;
    }
    if (e2 <= dx) {
      err += dx;
      ay += sy;
    }
  }
}

/** Outlined limb (arm / leg). */
export function limb(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  fill: string,
  t = 2,
): void {
  line(ctx, x0, y0, x1, y1, t + 2, PAL.ink);
  line(ctx, x0, y0, x1, y1, t, fill);
}

/** Two-segment outlined limb through an elbow / knee. */
export function limb2(
  ctx: Ctx,
  x0: number,
  y0: number,
  xm: number,
  ym: number,
  x1: number,
  y1: number,
  fill: string,
  t = 2,
): void {
  line(ctx, x0, y0, xm, ym, t + 2, PAL.ink);
  line(ctx, xm, ym, x1, y1, t + 2, PAL.ink);
  line(ctx, x0, y0, xm, ym, t, fill);
  line(ctx, xm, ym, x1, y1, t, fill);
}

/** Rounded (corner-cut) outlined box. */
export function box(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline: string = PAL.ink,
): void {
  px(ctx, x + 1, y, w - 2, h, outline);
  px(ctx, x, y + 1, w, h - 2, outline);
  px(ctx, x + 1, y + 1, w - 2, h - 2, fill);
}

function headShape(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string): void {
  px(ctx, x + 2, y, w - 4, h, PAL.ink);
  px(ctx, x, y + 2, w, h - 4, PAL.ink);
  px(ctx, x + 1, y + 1, w - 2, h - 2, PAL.ink);
  px(ctx, x + 2, y + 1, w - 4, h - 2, fill);
  px(ctx, x + 1, y + 2, w - 2, h - 4, fill);
}

function fist(ctx: Ctx, x: number, y: number): void {
  px(ctx, x - 2, y - 2, 4, 4, PAL.ink);
  px(ctx, x - 1, y - 1, 2, 2, PAL.skin);
}

/* ----------------------------------------------------------------------------
 * Kaomoji face parts (left eye patterns; right eye is mirrored)
 * Eye box: 5 wide x 5 tall, drawn starting at head row 5.
 * ------------------------------------------------------------------------- */

export type EyeKind =
  | 'ready' // ( ｀・ω・´ )
  | 'angry' // ( ◣皿◢ ) crisp white triangle
  | 'squeeze' // ( ＞皿＜ )
  | 'fever' // blazing flame triangle eyes
  | 'blocked' // ( °_° ; )
  | 'tears' // ( T Д T )
  | 'shock' // ( △ Д △ )
  | 'spiral' // (@ Д @)
  | 'cross' // (× _ ×)
  | 'happy' // ( ≧▽≦ )
  | 'caret' // ( ^▽^ )
  | 'sad' // ( ; _ ; )
  | 'tired' // ( - _ - )
  | 'refKind'; // friendly senior teacher arched-brow bean eyes

export type MouthKind = 'omega' | 'grit' | 'open' | 'happy' | 'flat' | 'small' | 'shout' | 'whistle';

const EYES: Record<EyeKind, readonly string[]> = {
  ready: ['kk...', '..kk.', '.....', '.kk..', '.kk..'],
  // Crisp high-contrast Kunio-kun white triangle eye with bold slanted brow + focused pupil
  angry: ['kk...', 'kwkk.', 'kwwkk', 'kwwkk', '.kkkk'],
  squeeze: ['.....', 'kk...', '..kk.', 'kk...', '.....'],
  // Blazing flame triangle eye: red-gold rim + bright white-hot core + slanted brow
  fever: ['kr...', 'kykk.', 'kywyk', 'kryrk', '.kkkk'],
  blocked: ['.....', '.kkk.', '.kwk.', '.kkk.', '.....'],
  tears: ['.....', 'kkkkk', '..k..', '..k..', '.....'],
  shock: ['..k..', '.kwk.', '.kwk.', 'kwkwk', 'kkkkk'],
  spiral: ['.kkk.', 'k...k', 'k.k.k', 'k..kk', '.kk..'],
  cross: ['k...k', '.k.k.', '..k..', '.k.k.', 'k...k'],
  happy: ['.....', 'kk...', '..kk.', 'kk...', 'kkkk.'],
  caret: ['.....', '.....', '.kk..', 'k..k.', '.....'],
  sad: ['.....', '.....', '.kk..', '.....', '.b...'],
  tired: ['.....', '.....', '.....', 'kkkk.', '.....'],
  // Kindly senior teacher: friendly arched silver-gray brow + crisp 2x2 black bean eye
  refKind: ['.ddd.', 'd....', '..kk.', '..kk.', '.....'],
};

const MOUTHS: Record<MouthKind, readonly string[]> = {
  omega: ['k.k.k', '.k.k.'],
  grit: ['kkkkkkk', 'kwkwkwk', 'kwkwkwk', 'kkkkkkk'],
  open: ['kkkkkk', 'kmmmmk', '.kmmk.', '..kk..'],
  happy: ['kkkkkk', 'kmttmk', '.kmmk.', '..kk..'],
  flat: ['kkkk'],
  small: ['.k.', 'kmk', '.k.'],
  shout: ['kkkkkkk', 'kwwwwwk', 'kmmmmmk', '.kkkkk.'],
  whistle: ['ssss', 'sggs'],
};

const FACE_COLORS: Record<string, string> = {
  k: PAL.ink,
  w: PAL.white,
  y: PAL.feverHot,
  o: PAL.fever,
  r: PAL.anger,
  b: PAL.tear,
  m: PAL.mouth,
  t: PAL.tongue,
  s: PAL.steel,
  g: PAL.steelDark,
  d: '#75687a',
  p: PAL.blush,
};

const ANGER_MARK = ['.r.r.', 'rr.rr', '.....', 'rr.rr', '.r.r.'];
const SWEAT = ['.b', 'bb', 'bb'];
const STAR = ['.y.', 'yyy', '.y.'];

export interface FaceOptions {
  eye: EyeKind;
  mouth: MouthKind;
  blush?: boolean;
  lookX?: number; // -1..1 eye shift (referee follows the rope)
  mouthYOffset?: number;
}

/** Draw kaomoji face inside a head whose top-left is (hx, hy), width hw. */
export function drawFace(ctx: Ctx, hx: number, hy: number, hw: number, f: number, opt: FaceOptions): void {
  const shift = Math.round((opt.lookX ?? 0) + (hw >= 16 ? f * 0.6 : 0));
  const leftEyeX = hx + Math.round(hw / 2) - 6 + shift;
  const rightEyeX = hx + Math.round(hw / 2) + 1 + shift;
  const eyeY = hy + 5;
  const eye = EYES[opt.eye];
  pattern(ctx, leftEyeX, eyeY, eye, FACE_COLORS, false);
  pattern(ctx, rightEyeX, eyeY, eye, FACE_COLORS, true);

  if (opt.blush) {
    px(ctx, leftEyeX, hy + 10, 2, 1, PAL.blush);
    px(ctx, rightEyeX + 3, hy + 10, 2, 1, PAL.blush);
  }

  const mouth = MOUTHS[opt.mouth];
  const mw = mouth[0].length;
  const mcx = hx + Math.round(hw / 2) + shift;
  const my = (opt.mouth === 'flat' ? hy + 11 : hy + 10) + (opt.mouthYOffset ?? 0);
  pattern(ctx, mcx - Math.floor(mw / 2), my, mouth, FACE_COLORS);

  if (opt.eye === 'tears') {
    // ( T Д T ) waterfall tear streams
    px(ctx, leftEyeX + 2, eyeY + 3, 2, 6, PAL.tear);
    px(ctx, rightEyeX + 1, eyeY + 3, 2, 6, PAL.tear);
    px(ctx, leftEyeX + 2, eyeY + 3, 1, 6, PAL.tearLight);
    px(ctx, rightEyeX + 1, eyeY + 3, 1, 6, PAL.tearLight);
  }
}

/* ----------------------------------------------------------------------------
 * Hair styles (drawn for facing right; flipped for facing left). Width 18.
 * Rows start 4 pixels above head top.
 * ------------------------------------------------------------------------- */

export type HairStyle = 'pompadour' | 'spiky' | 'messy' | 'short' | 'crew';

const HAIR: Record<HairStyle, readonly string[]> = {
  pompadour: [
    '......kkkkkkk.....',
    '....kkhhhhhhhkkk..',
    '..kkhhhhhhhhhhhhk.',
    '.khhhhhhhhhhhhhhhk',
    '.khhhhhhhhhhhhhhk.',
    '.khhhhhhhhhhhhhk..',
    '.khh..........hk..',
  ],
  spiky: [
    '..k...k...k...k...',
    '..kk.khk.khk.kk...',
    '.khhkhhhkhhhkhhk..',
    '.khhhhhhhhhhhhhhk.',
    '.khhhhhhhhhhhhhhk.',
    '.khhhhhhhhhhhhhhk.',
    '.khh..........hhk.',
  ],
  messy: [
    '..................',
    '....kk..kkk..k....',
    '..kkhhkkhhhkkhkk..',
    '.khhhhhhhhhhhhhhk.',
    'khhhhhhhhhhhhhhhk.',
    '.khhhhhhhhhhhhhhk.',
    '.khh.h.......hhk..',
  ],
  short: [
    '..................',
    '..................',
    '...kkkkkkkkkkkk...',
    '..khhhhhhhhhhhhk..',
    '.khhhhhhhhhhhhhhk.',
    '.khhhhhhhhhhhhhhk.',
    '.kh............hk.',
  ],
  crew: [
    '..................',
    '..................',
    '..kkkkkkkkkkkkkk..',
    '.khhhhhhhhhhhhhhk.',
    '.khhhhhhhhhhhhhhk.',
    '.khhhhhhhhhhhhhhk.',
    '.kh............hk.',
  ],
};

function drawHair(ctx: Ctx, hx: number, hy: number, style: HairStyle, color: string, f: number): void {
  pattern(ctx, hx - 1, hy - 4, HAIR[style], { k: PAL.ink, h: color }, f < 0);
}

function drawHeadband(ctx: Ctx, hx: number, hy: number, f: number, t: number, flutter: number): void {
  px(ctx, hx + 1, hy + 3, 14, 1, PAL.white);
  px(ctx, hx + 1, hy + 4, 14, 1, PAL.band);
  // Knot tails fluttering behind the head
  const tailX = f > 0 ? hx - 4 : hx + 16;
  const wave = Math.floor(t * (8 + flutter * 10)) % 2;
  const tails = wave === 0 ? ['kwwk', '.kwwk', 'kwk.'] : ['kwwk.', 'kwwwk', '.kwk.'];
  pattern(ctx, tailX, hy + 3 + (wave ? 0 : 1), tails, { k: PAL.ink, w: PAL.white }, f < 0);
}

/* ----------------------------------------------------------------------------
 * Athlete
 * ------------------------------------------------------------------------- */

export type AthletePose = 'rope' | 'sit' | 'jump';

export interface AthleteSpec {
  x: number; // anchor (between feet)
  gy: number; // ground y
  f: 1 | -1; // facing direction (+1 faces right, pulls left)
  team: PlayerId;
  hair: HairStyle;
  hairColor: string;
  pose: AthletePose;
  lean: number; // 0 stand .. 1 full heave
  pulse: number; // 0..1 squash on fresh pull
  skid: boolean;
  jump: number; // 0..1 jump height
  ropeY: number;
  eye: EyeKind;
  mouth: MouthKind;
  anger?: boolean;
  sweat?: boolean;
  alert?: boolean;
  mud?: boolean;
  stars?: boolean;
  tremble?: number;
  t: number; // seconds clock
}

interface AthleteGeom {
  hipX: number;
  hipY: number;
  topCx: number;
  headX: number;
  headY: number;
  frontShoulder: [number, number];
  backShoulder: [number, number];
  frontHand: [number, number];
  backHand: [number, number];
  frontFoot: [number, number];
  backFoot: [number, number];
}

function athleteGeom(a: AthleteSpec): AthleteGeom {
  const f = a.f;
  const tremble = a.tremble ?? 0;
  const x = a.x + tremble;
  if (a.pose === 'sit') {
    const hipX = x - f * 1;
    const hipY = a.gy - 3;
    const topCx = hipX - f * 1;
    return {
      hipX,
      hipY,
      topCx,
      headX: topCx - 8,
      headY: hipY - 11 - 14,
      frontShoulder: [topCx + f * 3, hipY - 9],
      backShoulder: [topCx - f * 3, hipY - 9],
      frontHand: [hipX - f * 7, a.gy - 2],
      backHand: [hipX + f * 7, a.gy - 4],
      frontFoot: [x + f * 10, a.gy - 1],
      backFoot: [x + f * 7, a.gy - 1],
    };
  }
  if (a.pose === 'jump') {
    const lift = Math.round(a.jump * 7);
    const hipX = x;
    const hipY = a.gy - 8 - lift;
    const topCx = hipX;
    const armHigh = lift > 3 ? 2 : 0;
    return {
      hipX,
      hipY,
      topCx,
      headX: topCx - 8,
      headY: hipY - 11 - 14,
      frontShoulder: [topCx + 5, hipY - 9],
      backShoulder: [topCx - 6, hipY - 9],
      frontHand: [topCx + 9, hipY - 24 - armHigh],
      backHand: [topCx - 10, hipY - 24 - armHigh],
      frontFoot: [x + 4, a.gy - 1 - lift + (lift > 2 ? 2 : 0)],
      backFoot: [x - 4, a.gy - 1 - lift + (lift > 2 ? 2 : 0)],
    };
  }

  const lean = Math.max(0, Math.min(1, a.lean));
  const L = Math.round(lean * 5);
  const crouch = Math.round(lean * 2);
  const squash = a.pulse > 0.45 ? 1 : 0;
  const hipX = x - f * L;
  const hipY = a.gy - 8 + crouch;
  const topCx = hipX - f * Math.round(lean * 7);
  const pullBack = Math.round(a.pulse * 2);
  let ffx = x + f * 7;
  if (a.skid) ffx += f * (2 + (Math.floor(a.t * 22) % 2));
  return {
    hipX,
    hipY,
    topCx,
    headX: topCx - 8 - f * Math.round(lean * 2),
    headY: hipY - 11 - 14 + squash,
    frontShoulder: [topCx + f * 3, hipY - 9 + squash],
    backShoulder: [topCx - f * 2, hipY - 9 + squash],
    frontHand: [x + f * 10 - f * pullBack, a.ropeY],
    backHand: [x + f * 5 - f * pullBack, a.ropeY],
    frontFoot: [ffx, a.gy - 1],
    backFoot: [x - f * 2, a.gy - 1],
  };
}

function shoe(ctx: Ctx, fx: number, fy: number, f: number, teamColor: string): void {
  pattern(
    ctx,
    fx - 3,
    fy - 2,
    ['.kkkk.', 'kwwttk', 'kkkkkk'],
    { k: PAL.ink, w: PAL.white, t: teamColor },
    f < 0,
  );
}

/** Torso drawn as a pixel parallelogram so it can "lean" without rotation. */
function torso(ctx: Ctx, g: AthleteGeom, a: AthleteSpec, shirt: string, shirtDark: string): void {
  const lean = a.pose === 'rope' ? Math.max(0, Math.min(1, a.lean)) : a.pose === 'sit' ? 0.15 : 0;
  const rows = 11 - (a.pose === 'rope' && a.pulse > 0.45 ? 1 : 0);
  for (let i = 0; i < rows; i++) {
    const off = -a.f * Math.round(lean * i * 0.7);
    const rx = g.hipX - 6 + off;
    const ry = g.hipY - 1 - i;
    if (i === rows - 1) {
      px(ctx, rx + 1, ry, 10, 1, PAL.ink);
      continue;
    }
    px(ctx, rx, ry, 1, 1, PAL.ink);
    px(ctx, rx + 11, ry, 1, 1, PAL.ink);
    if (i < 3) {
      // shorts
      px(ctx, rx + 1, ry, 10, 1, i === 0 ? PAL.ink : PAL.shorts);
      if (i === 1) px(ctx, rx + 5, ry, 2, 1, PAL.shortsShade);
    } else {
      px(ctx, rx + 1, ry, 10, 1, shirt);
      px(ctx, a.f > 0 ? rx + 1 : rx + 9, ry, 2, 1, shirtDark);
      if (i === rows - 2) px(ctx, rx + 4, ry, 4, 1, PAL.white); // collar trim
      if (i === 5 || i === 6) px(ctx, rx + 3, ry, 6, 1, i === 5 ? PAL.white : shirt); // chest stripe
    }
  }
}

export function drawAthlete(ctx: Ctx, a: AthleteSpec, layer: 'body' | 'arms'): void {
  const g = athleteGeom(a);
  const team = TEAM[a.team];
  const onRope = a.pose === 'rope';

  if (layer === 'arms') {
    if (!onRope) return;
    limb(ctx, g.frontShoulder[0], g.frontShoulder[1], g.frontHand[0], g.frontHand[1], PAL.skin, 2);
    fist(ctx, g.backHand[0], g.backHand[1]);
    fist(ctx, g.frontHand[0], g.frontHand[1]);
    return;
  }

  // Ground shadow
  if (a.pose !== 'jump' || a.jump < 0.2) {
    px(ctx, a.x - 7, a.gy, 15, 1, 'rgba(40,16,8,0.35)');
  } else {
    px(ctx, a.x - 5, a.gy, 11, 1, 'rgba(40,16,8,0.25)');
  }

  // Arms behind torso/head for free poses; symmetrical V-raise for jump so neither arm blocks the face
  if (a.pose === 'jump') {
    const elbowY = g.hipY - 15;
    limb2(ctx, g.backShoulder[0], g.backShoulder[1], g.topCx - 9, elbowY, g.backHand[0], g.backHand[1], PAL.skin, 2);
    limb2(ctx, g.frontShoulder[0], g.frontShoulder[1], g.topCx + 8, elbowY, g.frontHand[0], g.frontHand[1], PAL.skin, 2);
    fist(ctx, g.backHand[0], g.backHand[1]);
    fist(ctx, g.frontHand[0], g.frontHand[1]);
  } else {
    limb(ctx, g.backShoulder[0], g.backShoulder[1], g.backHand[0], g.backHand[1], PAL.skinShade, 2);
    if (!onRope) {
      fist(ctx, g.backHand[0], g.backHand[1]);
    }
  }

  // Legs + shoes (keep left/right uncrossed on symmetric forward jump)
  const hipL = a.pose === 'jump' ? g.hipX - 2 : g.hipX - a.f * 2;
  const hipR = a.pose === 'jump' ? g.hipX + 2 : g.hipX + a.f * 2;
  limb(ctx, hipL, g.hipY, g.backFoot[0], g.backFoot[1] - 2, a.pose === 'jump' ? PAL.skin : PAL.skinShade, 2);
  shoe(ctx, g.backFoot[0], g.backFoot[1], a.pose === 'jump' ? -1 : a.f, team.main);
  limb(ctx, hipR, g.hipY, g.frontFoot[0], g.frontFoot[1] - 2, PAL.skin, 2);
  shoe(ctx, g.frontFoot[0], g.frontFoot[1], a.pose === 'jump' ? 1 : a.f, team.main);

  torso(ctx, g, a, team.main, team.dark);

  // Head
  drawHair(ctx, g.headX, g.headY, a.hair, a.hairColor, a.f);
  headShape(ctx, g.headX, g.headY, 16, 15, PAL.skin);
  // re-draw hair cap rows over the head top so the silhouette reads clearly
  pattern(ctx, g.headX - 1, g.headY - 4, HAIR[a.hair].slice(0, 6), { k: PAL.ink, h: a.hairColor }, a.f < 0);
  drawHeadband(ctx, g.headX, g.headY, a.f, a.t, a.lean);
  drawFace(ctx, g.headX, g.headY, 16, a.pose === 'jump' ? 0 : a.f, {
    eye: a.eye,
    mouth: a.mouth,
    blush: a.eye !== 'tears' && a.eye !== 'spiral' && a.eye !== 'cross',
  });

  if (a.mud) {
    px(ctx, g.headX + 3, g.headY + 1, 3, 2, PAL.mud);
    px(ctx, g.headX + 11, g.headY + 12, 2, 2, PAL.mud);
    px(ctx, g.topCx - 3, g.hipY - 5, 3, 2, PAL.mud);
    px(ctx, g.topCx + 2, g.hipY - 2, 2, 2, PAL.mudLight);
  }
  if (a.anger) {
    pattern(ctx, a.f > 0 ? g.headX + 12 : g.headX - 1, g.headY - 3, ANGER_MARK, { r: PAL.anger });
  }
  if (a.sweat) {
    const bob = Math.floor(a.t * 6) % 2;
    pattern(ctx, a.f > 0 ? g.headX - 3 : g.headX + 17, g.headY + 6 + bob, SWEAT, { b: PAL.tear });
  }
  if (a.alert) {
    const ax = g.headX + 6;
    const ay = g.headY - 12;
    pattern(
      ctx,
      ax,
      ay,
      ['kkkkk', 'kykyk', 'kykyk', 'kykyk', 'kyyyk', 'kykyk', 'kkkkk'],
      { k: PAL.ink, y: PAL.gold },
    );
  }
  if (a.stars) {
    for (let i = 0; i < 3; i++) {
      const ang = a.t * 5 + (i * Math.PI * 2) / 3;
      pattern(
        ctx,
        g.headX + 7 + Math.round(Math.cos(ang) * 9),
        g.headY - 4 + Math.round(Math.sin(ang) * 2.5),
        STAR,
        { y: PAL.gold },
      );
    }
  }

  if (a.pose === 'sit') {
    // Front arm for sitting pose (propping on ground)
    limb(ctx, g.frontShoulder[0], g.frontShoulder[1], g.frontHand[0], g.frontHand[1], PAL.skin, 2);
    fist(ctx, g.frontHand[0], g.frontHand[1]);
  }
}

/** Head-only portrait for UI avatars. Draws into a 20x20 area. */
export function drawAvatar(ctx: Ctx, team: PlayerId, eye: EyeKind, mouth: MouthKind, t = 0): void {
  const f: 1 | -1 = team === 'top' ? 1 : -1;
  const hair: HairStyle = team === 'top' ? 'pompadour' : 'messy';
  const color = team === 'top' ? PAL.hairBlack : PAL.hairBrown;
  const hx = 2;
  const hy = 5;
  drawHair(ctx, hx, hy, hair, color, f);
  headShape(ctx, hx, hy, 16, 15, PAL.skin);
  pattern(ctx, hx - 1, hy - 4, HAIR[hair].slice(0, 6), { k: PAL.ink, h: color }, f < 0);
  px(ctx, hx + 1, hy + 3, 14, 1, PAL.white);
  px(ctx, hx + 1, hy + 4, 14, 1, PAL.band);
  drawFace(ctx, hx, hy, 16, f, { eye, mouth, blush: true });
  void t;
}

/* ----------------------------------------------------------------------------
 * Referee (cute Q-version chibi sports-day referee with sports cap & rosy cheeks)
 * ------------------------------------------------------------------------- */

export type RefereePose = 'hips' | 'gunUp' | 'bang' | 'whistle' | 'point' | 'cross';

export interface RefereeSpec {
  x: number;
  gy: number;
  pose: RefereePose;
  t: number;
  lookX: number; // -1..1
  pointDir: -1 | 1;
  flagColor: string;
  sweat?: boolean;
}

const REF_HAIR = [
  '....kkkkkkkkkk....',
  '..kkllllllllllkk..',
  '.kllllllslllllllk.',
  '.klllsslllssllllk.',
  '.klss........sslk.',
  '.ks............sk.',
  '.ks............sk.',
];
const TEACHER_STACHE = ['.mm..mm.', 'm......m'];
const GUN_UP = ['.kk.', 'kssk', 'kssk', 'kssk', 'kgsk', 'kkkk', '.kk.'];
const FLASH = [
  '...y...',
  '.y.w.y.',
  '..www..',
  'ywwwwwy',
  '..www..',
  '.y.w.y.',
  '...y...',
];

export function drawReferee(ctx: Ctx, r: RefereeSpec): void {
  const x = Math.round(r.x);
  const gy = r.gy;
  // Gentle playful Q-version idle bounce
  const bob = r.pose === 'hips' || r.pose === 'point' ? Math.round(Math.abs(Math.sin(r.t * 4.5)) * 1) : 0;
  const hipY = gy - 6 - bob;
  const shirtTop = hipY - 10;
  const headX = x - 8;
  const headY = shirtTop - 14;

  px(ctx, x - 7, gy, 15, 1, 'rgba(40,16,8,0.35)');

  // Cute stubby Q-version legs & white sneakers
  limb(ctx, x - 3, hipY, x - 3, gy - 2, PAL.skinShade, 2);
  limb(ctx, x + 3, hipY, x + 3, gy - 2, PAL.skin, 2);
  px(ctx, x - 6, gy - 3, 5, 3, PAL.ink);
  px(ctx, x + 2, gy - 3, 5, 3, PAL.ink);
  px(ctx, x - 5, gy - 2, 3, 1, PAL.white);
  px(ctx, x + 3, gy - 2, 3, 1, PAL.white);

  // Cute navy shorts
  box(ctx, x - 6, hipY - 3, 13, 5, '#2b334f');

  // Compact Q-version striped referee shirt (13px wide, cuter proportions)
  px(ctx, x - 6, shirtTop, 13, 9, PAL.ink);
  for (let c = 0; c < 11; c++) {
    px(ctx, x - 5 + c, shirtTop + 1, 1, 7, c % 3 === 1 ? PAL.ink : PAL.white);
  }
  px(ctx, x - 2, shirtTop + 1, 5, 1, PAL.ink); // collar
  // Cute red whistle lanyard
  px(ctx, x - 1, shirtTop + 2, 1, 3, PAL.mouth);
  px(ctx, x + 1, shirtTop + 2, 1, 3, PAL.mouth);
  if (r.pose !== 'whistle' && r.pose !== 'point') {
    px(ctx, x - 1, shirtTop + 4, 3, 2, PAL.gold);
  }

  // Arms by pose
  const lsx = x - 6;
  const rsx = x + 6;
  const sy = shirtTop + 2;
  const hipHandY = hipY - 2;
  const armHips = (side: -1 | 1) => {
    const sx = side < 0 ? lsx : rsx;
    limb2(ctx, sx, sy, sx + side * 4, sy + 3, x + side * 5, hipHandY, PAL.skin, 2);
  };

  if (r.pose === 'hips' || r.pose === 'whistle') {
    armHips(-1);
    armHips(1);
  } else if (r.pose === 'gunUp' || r.pose === 'bang') {
    armHips(-1);
    const hx = rsx + 3;
    const hy = headY - 5;
    limb(ctx, rsx, sy, hx, hy, PAL.skin, 2);
    pattern(ctx, hx - 2, hy - 7, GUN_UP, { k: PAL.ink, s: PAL.steel, g: PAL.steelDark });
    fist(ctx, hx, hy);
    if (r.pose === 'bang') {
      pattern(ctx, hx - 4, hy - 15, FLASH, { y: PAL.gold, w: PAL.white });
    }
  } else if (r.pose === 'point') {
    const d = r.pointDir;
    const sx = d < 0 ? lsx : rsx;
    const hx = sx + d * 10;
    limb(ctx, sx, sy, hx, sy - 1, PAL.skin, 2);
    fist(ctx, hx, sy - 1);
    px(ctx, hx + d * 2 - (d < 0 ? 2 : 0), sy - 2, 3, 2, PAL.ink);
    px(ctx, hx + d * 2 - (d < 0 ? 1 : 0), sy - 2, 1, 1, PAL.skin);
    // Victory flag arm
    const osx = d < 0 ? rsx : lsx;
    const fhx = osx - d * 4;
    const fhy = headY - 3;
    limb(ctx, osx, sy, fhx, fhy, PAL.skin, 2);
    px(ctx, fhx, fhy - 12, 1, 12, PAL.ink);
    const wave = Math.floor(r.t * 8) % 2;
    const fx = d < 0 ? fhx + 1 : fhx - 8;
    px(ctx, fx, fhy - 12 + wave, 8, 6, PAL.ink);
    px(ctx, fx + 1, fhy - 11 + wave, 6, 4, r.flagColor);
    fist(ctx, fhx, fhy);
  } else if (r.pose === 'cross') {
    limb(ctx, lsx, sy, x + 4, sy + 4, PAL.skin, 2);
    limb(ctx, rsx, sy, x - 4, sy + 4, PAL.skinShade, 2);
    fist(ctx, x + 4, sy + 4);
    fist(ctx, x - 4, sy + 4);
  }

  // Big cute round Q-version head with fluffy silver-gray hair (no cap)
  headShape(ctx, headX, headY, 16, 15, PAL.skin);
  pattern(ctx, headX - 1, headY - 4, REF_HAIR, {
    k: PAL.ink,
    l: '#d4d8e6',
    s: '#9397ab',
  });

  // Kid-friendly Q-version expressions per referee state (KO point expression preserved intact)
  const refEye: EyeKind =
    r.pose === 'point'
      ? 'caret'
      : r.pose === 'bang'
        ? 'happy'
        : r.pose === 'whistle'
          ? 'squeeze'
          : r.pose === 'gunUp'
            ? 'angry'
            : r.pose === 'cross'
              ? 'blocked'
              : 'refKind';

  const refMouth: MouthKind =
    r.pose === 'whistle' || r.pose === 'point'
      ? 'whistle'
      : r.pose === 'bang'
        ? 'happy'
        : 'flat';

  const showTeacherStache = r.pose === 'hips' || r.pose === 'gunUp' || r.pose === 'cross';

  drawFace(ctx, headX, headY, 16, 0, {
    eye: refEye,
    mouth: refMouth,
    blush: true,
    lookX: r.lookX,
    // Keep 1px skin separation between the twin mustache wings (hy+10..11) and the flat mouth line (hy+12)
    mouthYOffset: showTeacherStache ? 1 : 0,
  });

  if (showTeacherStache) {
    pattern(ctx, headX + 4 + Math.round(r.lookX), headY + 10, TEACHER_STACHE, {
      m: '#75687a',
    });
  }

  if (r.pose === 'whistle' || r.pose === 'point') {
    // Playful whistle sound waves
    const on = Math.floor(r.t * 10) % 2 === 0;
    if (on) {
      pattern(ctx, headX + 17, headY + 7, ['k.', '.k', '.k', 'k.'], { k: PAL.ink });
      pattern(ctx, headX - 3, headY + 7, ['.k', 'k.', 'k.', '.k'], { k: PAL.ink });
    }
  }
  if (r.sweat || r.pose === 'cross') {
    pattern(ctx, headX + 15, headY + 4, SWEAT, { b: PAL.tear });
  }
}

/* ----------------------------------------------------------------------------
 * Cheerleader (sailor uniform, pom-poms)
 * ------------------------------------------------------------------------- */

export type CheerMood = 'idle' | 'happy' | 'excited' | 'panic' | 'sad';

const PANIC_BANG = [
  '.kkk.kkk.',
  'krrk.krrk',
  'kryk.kryk',
  'krrk.krrk',
  '.kkk.kkk.',
  'kyyk.kyyk',
  '.kk...kk.',
];

export function drawCheerleader(
  ctx: Ctx,
  x: number,
  gy: number,
  team: PlayerId,
  mood: CheerMood,
  t: number,
  phaseOffset: number,
): void {
  const c = TEAM[team];
  const spd =
    mood === 'panic'
      ? 20
      : mood === 'excited'
        ? 14
        : mood === 'happy'
          ? 9
          : mood === 'idle'
            ? 4
            : 0;
  const amp =
    mood === 'panic'
      ? 4
      : mood === 'excited'
        ? 5
        : mood === 'happy'
          ? 3
          : mood === 'idle'
            ? 1
            : 0;
  const cyc = Math.sin((t + phaseOffset) * spd);
  const bounce = -Math.round(Math.abs(cyc) * amp);
  const shakeX = mood === 'panic' ? Math.round(Math.sin(t * 34)) : 0;
  const bx = Math.round(x) + shakeX;
  const by = gy + bounce;
  const hipY = by - 6;
  const topY = hipY - 10;
  const headX = bx - 7;
  const headY = topY - 13;

  px(ctx, Math.round(x) - 5, gy, 11, 1, 'rgba(40,16,8,0.3)');

  // legs
  limb(ctx, bx - 2, hipY, bx - 3, by - 2, PAL.skin, 1);
  limb(ctx, bx + 2, hipY, bx + 3, by - 2, PAL.skin, 1);
  px(ctx, bx - 5, by - 2, 4, 2, PAL.ink);
  px(ctx, bx + 2, by - 2, 4, 2, PAL.ink);

  // skirt
  pattern(
    ctx,
    bx - 6,
    hipY - 3,
    ['..kkkkkkkk..', '.kssssssssk.', 'kssSssSsssSk', 'kkkkkkkkkkkk'],
    { k: PAL.ink, s: c.main, S: c.dark },
  );
  // sailor top
  px(ctx, bx - 5, topY, 11, 8, PAL.ink);
  px(ctx, bx - 4, topY + 1, 9, 6, PAL.white);
  px(ctx, bx - 4, topY + 1, 9, 1, c.main); // collar
  pattern(ctx, bx - 1, topY + 2, ['rrr', '.r.'], { r: PAL.mouth }); // scarf

  // arms + pom-poms
  const up = mood === 'sad' ? false : cyc > 0;
  let lHand: [number, number];
  let rHand: [number, number];
  if (mood === 'sad') {
    lHand = [bx - 8, topY + 8];
    rHand = [bx + 8, topY + 8];
  } else if (mood === 'panic') {
    lHand = [bx - 9, topY - (up ? 10 : 5)];
    rHand = [bx + 9, topY - (up ? 5 : 10)];
  } else {
    lHand = up ? [bx - 9, topY - 9] : [bx - 9, topY - 2];
    rHand = up ? [bx + 9, topY - 2] : [bx + 9, topY - 9];
  }
  limb(ctx, bx - 5, topY + 2, lHand[0], lHand[1], PAL.skin, 1);
  limb(ctx, bx + 5, topY + 2, rHand[0], rHand[1], PAL.skin, 1);
  const pom = ['.kkkkk.', 'kpPpPpk', 'kPpPpPk', 'kpPpPpk', '.kkkkk.'];
  const pomC = { k: PAL.ink, p: c.main, P: c.light };
  pattern(ctx, lHand[0] - 3, lHand[1] - 2, pom, pomC);
  pattern(ctx, rHand[0] - 3, rHand[1] - 2, pom, pomC);

  if (mood === 'panic') {
    // High-contrast gold + dark-tipped speed lines on both frantic pom-poms
    px(ctx, lHand[0] - 4, lHand[1] - 4, 2, 1, PAL.feverHot);
    px(ctx, lHand[0] - 5, lHand[1] - 4, 1, 1, PAL.ink);
    px(ctx, rHand[0] + 3, rHand[1] - 4, 2, 1, PAL.feverHot);
    px(ctx, rHand[0] + 5, rHand[1] - 4, 1, 1, PAL.ink);
  } else if (mood === 'excited') {
    const sparkOn = Math.floor(t * 10) % 2 === 0;
    const sp = sparkOn ? lHand : rHand;
    pattern(ctx, sp[0] - 1, sp[1] - 7, STAR, { y: PAL.gold });
  }

  // long hair behind head
  px(ctx, headX - 1, headY + 3, 16, 12, PAL.ink);
  px(ctx, headX, headY + 4, 14, 10, PAL.hairBrown);
  headShape(ctx, headX, headY, 14, 13, PAL.skin);
  // bangs
  px(ctx, headX + 1, headY, 12, 1, PAL.ink);
  px(ctx, headX + 1, headY + 1, 12, 3, PAL.hairBrown);
  px(ctx, headX + 1, headY + 4, 2, 2, PAL.hairBrown);
  px(ctx, headX + 11, headY + 4, 2, 2, PAL.hairBrown);
  // bow
  pattern(ctx, headX + 9, headY - 3, ['kk.kk', 'kbkbk', 'kk.kk'], { k: PAL.ink, b: c.main });

  drawFace(ctx, headX, headY - 1, 14, 0, {
    eye: mood === 'sad' ? 'sad' : mood === 'panic' ? 'squeeze' : 'caret',
    mouth: mood === 'sad' ? 'flat' : mood === 'panic' ? 'open' : 'happy',
    blush: true,
  });

  if (mood === 'panic') {
    const sb = Math.floor(t * 9) % 2;
    pattern(ctx, headX - 4, headY + 4 + sb, SWEAT, { b: PAL.tear });
    pattern(ctx, headX + 16, headY + 4 + (1 - sb), SWEAT, { b: PAL.tear });
    const bangY = headY - 12 - (Math.floor(t * 12) % 2);
    pattern(ctx, headX + 2, bangY, PANIC_BANG, {
      k: PAL.ink,
      y: PAL.feverHot,
      r: PAL.anger,
    });
  }
}

/* ----------------------------------------------------------------------------
 * Misc helpers
 * ------------------------------------------------------------------------- */

/** Small deterministic PRNG for static background noise. */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Pixel speech bubble with text (uses Cubic 11 pixel font when loaded). */
export function speechBubble(ctx: Ctx, cx: number, bottomY: number, text: string, accent: string): void {
  ctx.font = '12px "Cubic11", "Noto Sans TC", monospace';
  const tw = Math.ceil(ctx.measureText(text).width);
  const w = tw + 8;
  const h = 15;
  const x = Math.round(cx - w / 2);
  const y = Math.round(bottomY - h - 3);
  px(ctx, x + 1, y, w - 2, h, PAL.ink);
  px(ctx, x, y + 1, w, h - 2, PAL.ink);
  px(ctx, x + 1, y + 1, w - 2, h - 2, PAL.white);
  px(ctx, x + 1, y + h - 3, w - 2, 1, accent);
  // tail
  px(ctx, Math.round(cx) - 2, y + h, 5, 1, PAL.ink);
  px(ctx, Math.round(cx) - 1, y + h + 1, 3, 1, PAL.ink);
  px(ctx, Math.round(cx) - 1, y + h - 1, 3, 1, PAL.white);
  px(ctx, Math.round(cx), y + h + 2, 1, 1, PAL.ink);
  ctx.fillStyle = PAL.ink;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + 4, y + 1);
}

/** Outlined pixel text (e.g. "BANG!") */
export function outlinedText(ctx: Ctx, x: number, y: number, text: string, fill: string, size = 12): void {
  ctx.font = `${size}px "Cubic11", "Noto Sans TC", monospace`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.ink;
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
  ]) {
    ctx.fillText(text, Math.round(x) + dx, Math.round(y) + dy);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, Math.round(x), Math.round(y));
}

/* ----------------------------------------------------------------------------
 * Center Mud Pit (recessed sunken earthen lip, deep wet mud, splashes & bubbles)
 * ------------------------------------------------------------------------- */

/** Static sunken mud pit drawn onto the offscreen background buffer. */
export function drawMudPit(ctx: Ctx, cx: number, gy: number, compact: boolean): void {
  const mw = compact ? 28 : 38;
  const mh = 14;
  const mx = cx - Math.floor(mw / 2);
  const my = gy - 4;

  // Raised sun-baked clay rim lip along bottom edge (gives dug-in depth)
  px(ctx, mx + 2, my + mh, mw - 4, 1, '#e59a66');
  px(ctx, mx + 4, my + mh - 1, mw - 8, 1, '#e59a66');

  // Crisp dark outer silhouette
  px(ctx, mx + 5, my, mw - 10, mh, PAL.ink);
  px(ctx, mx + 2, my + 1, mw - 4, mh - 2, PAL.ink);
  px(ctx, mx + 1, my + 2, mw - 2, mh - 4, PAL.ink);
  px(ctx, mx, my + 4, mw, mh - 8, PAL.ink);

  // Recessed dark pit earthen bank (visible top 2px wall dropping into the pit)
  px(ctx, mx + 5, my + 1, mw - 10, mh - 2, '#331c0f');
  px(ctx, mx + 2, my + 2, mw - 4, mh - 4, '#331c0f');
  px(ctx, mx + 1, my + 4, mw - 2, mh - 8, '#331c0f');

  // Deep wet dark-chocolate mud surface starting 2px below the top rim
  px(ctx, mx + 5, my + 3, mw - 10, mh - 4, '#4d2c17');
  px(ctx, mx + 2, my + 3, mw - 4, mh - 5, '#4d2c17');
  px(ctx, mx + 1, my + 4, mw - 2, mh - 7, '#4d2c17');

  // Swirling thick muddy pool layers
  px(ctx, mx + 5, my + 4, mw - 10, mh - 6, '#694022');
  px(ctx, mx + 7, my + 5, mw - 14, mh - 8, '#7d4d2a');

  // Viscous glossy mud highlights (warm caramel + cream specular glints, unmistakably thick mud)
  px(ctx, mx + 6, my + 5, 7, 1, '#b87e49');
  px(ctx, mx + 7, my + 5, 2, 1, '#fff3d6');
  px(ctx, mx + mw - 13, my + 8, 6, 1, '#b87e49');
  px(ctx, mx + mw - 11, my + 8, 2, 1, '#fff3d6');
  px(ctx, mx + Math.floor(mw / 2) - 3, my + 4, 5, 1, '#9e6839');
  px(ctx, mx + Math.floor(mw / 2) - 1, my + 7, 4, 1, '#4d2c17');

  // Scattered mud splatter globs outside the pit edge on the red clay track
  px(ctx, mx - 4, my + 5, 2, 1, PAL.mudDark);
  px(ctx, mx - 3, my + 10, 3, 2, PAL.mud);
  px(ctx, mx + mw + 2, my + 4, 2, 2, PAL.mudDark);
  px(ctx, mx + mw + 4, my + 9, 2, 1, PAL.mud);
  px(ctx, mx + 6, my + mh + 1, 3, 1, PAL.mudDark);
  px(ctx, mx + mw - 9, my + mh + 2, 2, 1, PAL.mud);
}

/** Animated comical popping mud bubbles inside the center mud pit. */
export function drawMudBubbles(ctx: Ctx, cx: number, gy: number, compact: boolean, t: number): void {
  const bubbles = [
    { dx: compact ? -6 : -9, dy: 2, p: 0.0 },
    { dx: 2, dy: 5, p: 0.35 },
    { dx: compact ? 7 : 10, dy: 1, p: 0.68 },
  ];
  for (const b of bubbles) {
    const bx = Math.round(cx + b.dx);
    const by = Math.round(gy + b.dy);
    const u = (t * 0.56 + b.p) % 1;
    if (u < 0.35) {
      // Small rising mud dome
      px(ctx, bx - 1, by - 1, 3, 2, PAL.ink);
      px(ctx, bx - 1, by, 3, 1, '#9e6839');
      px(ctx, bx, by - 1, 1, 1, '#fff3d6');
    } else if (u < 0.60) {
      // Swollen mud bubble
      px(ctx, bx - 2, by - 2, 5, 3, PAL.ink);
      px(ctx, bx - 1, by - 1, 3, 2, '#9e6839');
      px(ctx, bx - 1, by - 1, 2, 1, '#fff3d6');
    } else if (u < 0.82) {
      // Popped ripple + tiny mud droplets
      px(ctx, bx - 3, by, 2, 1, '#c9935b');
      px(ctx, bx + 2, by, 2, 1, '#c9935b');
      px(ctx, bx - 2, by - 3, 1, 1, PAL.mudLight);
      px(ctx, bx + 2, by - 2, 1, 1, PAL.mudDark);
    }
  }
}
