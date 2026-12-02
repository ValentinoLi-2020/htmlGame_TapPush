import { useEffect, useRef } from 'react';
import type { PlayerId } from '../game/types';

export interface TugTrackSharedState {
  displayPosition: number; // -100..+100 (+100 = top/red winning, pulls rope UP)
  topPressed: boolean;
  bottomPressed: boolean;
  topCpm: number;
  bottomCpm: number;
  topBlockedAtMs: number;
  bottomBlockedAtMs: number;
  koEnabled: boolean;
  isPlaying: boolean;
  isCountdown: boolean;
  pendingPulls: PlayerId[];
  requestDraw: () => void;
}

interface TrackParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface TugOfWarTrackProps {
  sharedRef: React.MutableRefObject<TugTrackSharedState>;
}

const MAX_PARTICLES = 60;
const FEVER_CPM_THRESHOLD = 250;

export function TugOfWarTrack({ sharedRef }: TugOfWarTrackProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles: TrackParticle[] = Array.from(
      { length: MAX_PARTICLES },
      () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 3.5,
        life: 0,
        maxLife: 0.35,
        color: '#FFFFFF',
      }),
    );
    let particleCursor = 0;

    let width = container.clientWidth || 120;
    let height = container.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let isRunning = false;
    let lastTime = performance.now();

    // Smooth visual pull-impulse springs per side (0..1)
    let topHeave = 0;
    let bottomHeave = 0;
    let ropeShake = 0;
    let animClock = 0;
    let mudSplashTimer = 0;
    let lastRenderedPos = NaN;
    let lastTopPressed = false;
    let lastBotPressed = false;

    const spawnDust = (
      x: number,
      y: number,
      player: PlayerId,
      count: number,
      isMud = false,
    ) => {
      const dirY = player === 'top' ? 1 : -1;
      const palette = isMud
        ? ['#78350F', '#A16207', '#D97706', '#E2E8F0']
        : player === 'top'
          ? ['#F8FAFC', '#FDA4AF', '#FEF08A']
          : ['#F8FAFC', '#93C5FD', '#FEF08A'];

      for (let i = 0; i < count; i++) {
        const p = particles[particleCursor];
        particleCursor = (particleCursor + 1) % MAX_PARTICLES;
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 26;
        p.y = y + (Math.random() - 0.5) * 10;
        p.vx = (Math.random() - 0.5) * (isMud ? 110 : 75);
        p.vy = dirY * (28 + Math.random() * (isMud ? 80 : 60));
        p.radius = isMud ? 2.5 + Math.random() * 4 : 2.5 + Math.random() * 3.5;
        p.maxLife = isMud ? 0.3 + Math.random() * 0.22 : 0.24 + Math.random() * 0.2;
        p.life = p.maxLife;
        p.color = palette[i % palette.length];
      }
    };

    /**
     * Draws an overhead front-facing tug-of-war athlete grounded in real TWIF biomechanics:
     * - Square chest & face directed straight toward the opponent (BOTH eyes clearly visible!)
     * - Wide athletic stance with BOTH feet braced forward toward center
     * - Outer hand (farther from rope) reaches across chest to grip the FRONT of the rope
     * - Inner hand (closer to rope) tucks tight against ribs/waist to clamp the BACK of the rope
     * - 4 live facial expressions: focused (● ●), pulling (> <), fever (blazing), skidding (⊙ ⊙ + sweat)
     */
    const drawAthlete = (
      ropeX: number,
      anchorY: number,
      side: PlayerId,
      scale: number,
      heave: number,
      isPressed: boolean,
      isSkidding: boolean,
      isFever: boolean,
      isCountdown: boolean,
      sideSign: number, // -1 = left of rope, +1 = right of rope
      phase: number,
    ) => {
      const dir = side === 'top' ? -1 : 1; // direction they pull toward (own goal)
      const faceDir = -dir; // direction they face (straight toward opponent)

      const jersey = side === 'top' ? '#F43F5E' : '#3B82F6';
      const jerseyDark = side === 'top' ? '#9F1239' : '#1E40AF';
      const shorts = side === 'top' ? '#881337' : '#1E3A8A';
      const headband = side === 'top' ? '#FFE4E6' : '#DBEAFE';
      const skin = '#FDE68A';

      const skidJitter = isSkidding ? Math.sin(phase * 36) * 2.3 : 0;
      const pullForce = isPressed ? 1 : heave * 0.85;

      ctx.save();
      ctx.translate(ropeX, anchorY);
      ctx.scale(scale, scale);

      // Torso center shifts backward toward own goal (dir) when pulling hard
      const bodyX = sideSign * 19 + skidJitter;
      const bodyY =
        dir *
        (isPressed
          ? 7 + heave * 5.5
          : isSkidding
            ? -4
            : isCountdown
              ? 3.5
              : 1 + heave * 2.5);

      // Wide front-facing shoulders angled slightly (~15deg) so inner side hugs the rope
      const innerShoulderX = bodyX - sideSign * 7.5;
      const innerShoulderY = bodyY + dir * 1.8;
      const outerShoulderX = bodyX + sideSign * 7.8;
      const outerShoulderY = bodyY + faceDir * 1.8;

      // Both feet planted wide & forward toward opponent (faceDir) to brace against turf
      const innerFootX = bodyX - sideSign * 5.5;
      const innerFootY =
        bodyY +
        faceDir * (isPressed ? 18 : isSkidding ? 12 + skidJitter : isCountdown ? 16 : 15);
      const outerFootX = bodyX + sideSign * 7;
      const outerFootY =
        bodyY +
        faceDir * (isPressed ? 15 : isSkidding ? 10 - skidJitter : isCountdown ? 14 : 13);

      // TWO HANDS ON THE ROPE (x = 0):
      // - Outer hand reaches across chest -> FRONT grip (closer to opponent)
      // - Inner hand clamps tight at ribs/waist -> BACK grip (closer to own goal)
      const frontHandY =
        faceDir *
        (isPressed
          ? 9 - heave * 4.5
          : isSkidding
            ? 20
            : isCountdown
              ? 15
              : 18 - heave * 3);
      const backHandY =
        faceDir *
        (isPressed
          ? -6 - heave * 4.5
          : isSkidding
            ? 5
            : isCountdown
              ? 0
              : 2 - heave * 3);

      // Fever flame aura behind athlete when >= 250 CPM
      if (isFever) {
        const auraR = 22 + Math.sin(phase * 22) * 2.8;
        const auraGrad = ctx.createRadialGradient(
          bodyX,
          bodyY,
          4,
          bodyX,
          bodyY,
          auraR,
        );
        auraGrad.addColorStop(
          0,
          side === 'top'
            ? 'rgba(251, 113, 133, 0.58)'
            : 'rgba(96, 165, 250, 0.58)',
        );
        auraGrad.addColorStop(
          0.6,
          side === 'top'
            ? 'rgba(250, 204, 21, 0.28)'
            : 'rgba(56, 189, 248, 0.28)',
        );
        auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(bodyX, bodyY, auraR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground contact shadow beneath braced stance
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(bodyX, bodyY + faceDir * 6, 14, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // --- WIDE BRACED LEGS & SNEAKERS (planted forward toward opponent) ---
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Inner leg
      ctx.beginPath();
      ctx.moveTo(bodyX - sideSign * 4.5, bodyY + faceDir * 3);
      ctx.lineTo(innerFootX, innerFootY);
      ctx.stroke();
      // Outer leg
      ctx.beginPath();
      ctx.moveTo(bodyX + sideSign * 4.5, bodyY + faceDir * 3);
      ctx.lineTo(outerFootX, outerFootY);
      ctx.stroke();

      // Athletic sneakers / cleats facing opponent
      const drawSneaker = (fx: number, fy: number) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(fx, fy, 3.6, 4.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = jersey;
        ctx.beginPath();
        ctx.ellipse(fx, fy - faceDir * 0.8, 2.7, 3.3, 0, 0, Math.PI * 2);
        ctx.fill();
      };
      drawSneaker(innerFootX, innerFootY);
      drawSneaker(outerFootX, outerFootY);

      // --- SHORTS / LOWER TORSO ---
      ctx.fillStyle = shorts;
      ctx.beginPath();
      ctx.roundRect(bodyX - 8.5, bodyY + faceDir * 1.5 - 4, 17, 8, 3.5);
      ctx.fill();

      // --- INNER ARM (內側手在後: tucked tight by ribs/waist clamping BACK of rope) ---
      const innerElbowX = innerShoulderX + sideSign * 2;
      const innerElbowY = (innerShoulderY + backHandY) * 0.5 + dir * 2.5;
      ctx.strokeStyle = skin;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(innerShoulderX, innerShoulderY);
      ctx.lineTo(innerElbowX, innerElbowY);
      ctx.lineTo(0, backHandY);
      ctx.stroke();

      // --- WIDE FRONT-FACING JERSEY TORSO ---
      ctx.save();
      ctx.translate(bodyX, bodyY);
      ctx.rotate(sideSign * faceDir * -0.18); // subtle athletic torque toward rope
      ctx.fillStyle = jersey;
      ctx.strokeStyle = jerseyDark;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-9.5, -6, 19, 12, 5.5);
      ctx.fill();
      ctx.stroke();

      // White chest athletic stripe
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillRect(-7, -1.5, 14, 2.6);
      ctx.restore();

      // --- OUTER ARM (外側手在前: reaches cleanly across chest to grip FRONT of rope!) ---
      const outerElbowX = bodyX + sideSign * 3.5;
      const outerElbowY = bodyY + faceDir * (isPressed ? 8.5 : 11);
      ctx.strokeStyle = skin;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(outerShoulderX, outerShoulderY);
      ctx.lineTo(outerElbowX, outerElbowY);
      ctx.lineTo(0, frontHandY);
      ctx.stroke();

      // --- TWO GLOVED FISTS FIRMLY ON THE VERTICAL ROPE ---
      const drawGlove = (hy: number, isFront: boolean) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = isFront ? jersey : jerseyDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, hy, 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      };
      drawGlove(backHandY, false);
      drawGlove(frontHandY, true);

      // --- FRONT-FACING HEAD WITH BOTH EYES & LIVE EXPRESSIONS ---
      const headX = bodyX;
      const headY = bodyY + dir * (isPressed ? 6.5 : isSkidding ? 2 : 5);
      const headR = 7.2;

      // Head base
      ctx.fillStyle = skin;
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Team headband across upper crown
      ctx.strokeStyle = headband;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(headX - 6.6, headY + dir * 2.2);
      ctx.lineTo(headX + 6.6, headY + dir * 2.2);
      ctx.stroke();

      // Fluttering headband ribbon tails behind head toward pull direction (dir)
      ctx.strokeStyle = jersey;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(headX + sideSign * 4.5, headY + dir * 3.8);
      ctx.lineTo(
        headX + sideSign * (8 + pullForce * 4),
        headY + dir * (10 + pullForce * 4 + Math.sin(phase * 24) * 2),
      );
      ctx.stroke();

      // BOTH EYES & MOUTH (facing straight toward opponent in faceDir!)
      const leftEyeX = headX - 2.8;
      const rightEyeX = headX + 2.8;
      const eyeY = headY + faceDir * 1.4;
      const mouthY = headY + faceDir * 4.2;

      if (isSkidding) {
        // Panicked wide eyes (⊙ ⊙) + open gasp mouth + cold sweat drops!
        for (const ex of [leftEyeX, rightEyeX]) {
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(ex, eyeY, 2.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.arc(ex, eyeY + faceDir * 0.4, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
        // Open tense 'o' mouth
        ctx.fillStyle = '#991B1B';
        ctx.beginPath();
        ctx.arc(headX, mouthY, 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Flying blue sweat drop on temple
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(
          headX + sideSign * 8.2,
          headY + faceDir * 0.5 + Math.sin(phase * 18) * 1.6,
          2.2,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      } else if (isFever) {
        // Blazing Fever eyes + fierce V-brows + battle cry mouth!
        ctx.fillStyle = '#FEF08A';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.2;
        for (const ex of [leftEyeX, rightEyeX]) {
          ctx.beginPath();
          ctx.arc(ex, eyeY, 1.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Fierce inward slanted eyebrows (\ /)
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 1.6, eyeY - faceDir * 2);
        ctx.lineTo(leftEyeX + 1.6, eyeY - faceDir * 0.8);
        ctx.moveTo(rightEyeX + 1.6, eyeY - faceDir * 2);
        ctx.lineTo(rightEyeX - 1.6, eyeY - faceDir * 0.8);
        ctx.stroke();
        // Energetic shouting mouth
        ctx.fillStyle = '#991B1B';
        ctx.beginPath();
        ctx.ellipse(headX, mouthY, 2.2, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (isPressed) {
        // Straining squeezed eyes (> <) + clenched grit teeth!
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        // Left eye '>'
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 1.4, eyeY - 1.2);
        ctx.lineTo(leftEyeX + 1.1, eyeY);
        ctx.lineTo(leftEyeX - 1.4, eyeY + 1.2);
        ctx.stroke();
        // Right eye '<'
        ctx.beginPath();
        ctx.moveTo(rightEyeX + 1.4, eyeY - 1.2);
        ctx.lineTo(rightEyeX - 1.1, eyeY);
        ctx.lineTo(rightEyeX + 1.4, eyeY + 1.2);
        ctx.stroke();
        // Clenched white teeth line
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.roundRect(headX - 2.3, mouthY - 1, 4.6, 2.1, 0.8);
        ctx.fill();
        ctx.stroke();
      } else {
        // Focused ready / re-grip eyes (● ●) staring straight down the rope
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(leftEyeX, eyeY, 1.45, 0, Math.PI * 2);
        ctx.arc(rightEyeX, eyeY, 1.45, 0, Math.PI * 2);
        ctx.fill();
        // Tiny catchlights so eyes feel alive
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(leftEyeX - 0.4, eyeY - faceDir * 0.4, 0.45, 0, Math.PI * 2);
        ctx.arc(rightEyeX - 0.4, eyeY - faceDir * 0.4, 0.45, 0, Math.PI * 2);
        ctx.fill();
        // Determined mouth line
        ctx.strokeStyle = '#7C2D12';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(headX - 1.8, mouthY);
        ctx.lineTo(headX + 1.8, mouthY);
        ctx.stroke();
      }

      // Strain motion arcs behind shoulders during active heave
      if (isPressed && heave > 0.25) {
        ctx.strokeStyle =
          side === 'top'
            ? 'rgba(253, 164, 175, 0.82)'
            : 'rgba(147, 197, 253, 0.82)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(headX - 7, headY + dir * 8);
        ctx.lineTo(headX - 10, headY + dir * 13);
        ctx.moveTo(headX + 7, headY + dir * 8);
        ctx.lineTo(headX + 10, headY + dir * 13);
        ctx.stroke();
      }

      ctx.restore();
    };

    /**
     * Draws an animated endzone cheerleader waving two fluffy pom-poms.
     */
    const drawCheerleader = (
      x: number,
      y: number,
      side: PlayerId,
      cpm: number,
      isPressed: boolean,
      isLeading: boolean,
      isFever: boolean,
      phase: number,
      scale: number,
    ) => {
      const speed = 5.5 + Math.min(24, cpm / 18);
      const jumpAmp = isFever
        ? 9.5
        : isPressed
          ? 7
          : cpm > 60
            ? 5
            : isLeading
              ? 3.2
              : 1.5;
      const bounce = -Math.abs(Math.sin(phase * speed)) * jumpAmp;
      const wave = Math.sin(phase * speed * 1.15);
      const uniform = side === 'top' ? '#E11D48' : '#2563EB';
      const skirt = side === 'top' ? '#FB7185' : '#60A5FA';
      const pomColor = isFever
        ? '#FDE047'
        : side === 'top'
          ? '#FDA4AF'
          : '#93C5FD';
      const pomCore = side === 'top' ? '#FFF1F2' : '#EFF6FF';
      const faceDir = side === 'top' ? 1 : -1;

      ctx.save();
      ctx.translate(x, y + bounce);
      ctx.scale(scale, scale);

      // Fever golden sparkle halo behind excited cheerleader
      if (isFever) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
        ctx.beginPath();
        ctx.arc(0, -4, 18 + Math.sin(phase * 20) * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 12 - bounce * 0.4, 9, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-3, 5);
      ctx.lineTo(-4.5, 11);
      ctx.moveTo(3, 5);
      ctx.lineTo(4.5, 11);
      ctx.stroke();

      // Skirt
      ctx.fillStyle = skirt;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(5, 0);
      ctx.lineTo(8.5, 7.5);
      ctx.lineTo(-8.5, 7.5);
      ctx.closePath();
      ctx.fill();

      // Uniform torso
      ctx.fillStyle = uniform;
      ctx.beginPath();
      ctx.roundRect(-5.5, -7, 11, 9, 3);
      ctx.fill();

      // White chevron stripe
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3.5, -3.5);
      ctx.lineTo(0, -1);
      ctx.lineTo(3.5, -3.5);
      ctx.stroke();

      // Head
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(0, -12, 5.2, 0, Math.PI * 2);
      ctx.fill();

      // Twin pom hair bows
      ctx.fillStyle = skirt;
      ctx.beginPath();
      ctx.arc(-3.6, -16.2, 2.3, 0, Math.PI * 2);
      ctx.arc(3.6, -16.2, 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Raised waving arms holding pom-poms
      const leftPomX = -11.5 - wave * 2.5;
      const leftPomY = -14 + (isPressed || isFever ? -4 : wave * 4) * faceDir * 0.55;
      const rightPomX = 11.5 + wave * 2.5;
      const rightPomY = -14 - (isPressed || isFever ? 4 : wave * 4) * faceDir * 0.55;

      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-5, -5);
      ctx.lineTo(leftPomX, leftPomY);
      ctx.moveTo(5, -5);
      ctx.lineTo(rightPomX, rightPomY);
      ctx.stroke();

      // Fluffy Pom-Poms
      const drawFluffyPom = (px: number, py: number, spin: number) => {
        const rad = isFever ? 7.2 : isPressed ? 6.4 : 5.2;
        ctx.strokeStyle = pomColor;
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + spin;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(a) * rad, py + Math.sin(a) * rad);
          ctx.stroke();
        }
        ctx.fillStyle = pomCore;
        ctx.beginPath();
        ctx.arc(px, py, 2.3, 0, Math.PI * 2);
        ctx.fill();
      };

      drawFluffyPom(leftPomX, leftPomY, phase * 2.8);
      drawFluffyPom(rightPomX, rightPomY, -phase * 2.8);

      ctx.restore();
    };

    /**
     * Draws an energetic Fever cheer banner ("衝啊!" / "爆氣!") when CPM >= 250.
     */
    const drawFeverSign = (
      x: number,
      y: number,
      side: PlayerId,
      phase: number,
      scale: number,
    ) => {
      const wobble = Math.sin(phase * 18) * 0.08;
      const bg = side === 'top' ? '#F43F5E' : '#2563EB';
      const border = '#FDE047';

      ctx.save();
      ctx.translate(x, y + Math.sin(phase * 14) * 2.5);
      ctx.rotate(wobble);
      ctx.scale(scale, scale);

      ctx.fillStyle = bg;
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-28, -11, 56, 22, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 11px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('爆氣衝啊!', 0, 0.5);

      ctx.restore();
    };

    /**
     * Draws a diagonal hazard-striped mud pit danger zone right in front of each victory line.
     */
    const drawMudDangerStrip = (
      yStart: number,
      stripHeight: number,
      accentRgba: string,
      isAlertActive: boolean,
      phase: number,
    ) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(4, yStart, width - 8, stripHeight);
      ctx.clip();

      // Earthy mud-pit base wash
      ctx.fillStyle = isAlertActive
        ? `rgba(120, 53, 15, ${(0.55 + Math.sin(phase * 20) * 0.15).toFixed(3)})`
        : 'rgba(69, 26, 3, 0.42)';
      ctx.fillRect(4, yStart, width - 8, stripHeight);

      // Diagonal caution stripes
      ctx.strokeStyle = isAlertActive ? 'rgba(250, 204, 21, 0.55)' : accentRgba;
      ctx.lineWidth = 5;
      const step = 16;
      for (let x = -stripHeight; x < width + stripHeight; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, yStart + stripHeight);
        ctx.lineTo(x + stripHeight, yStart);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      animClock += dt;

      const state = sharedRef.current;
      const cx = width * 0.5;
      const scale = Math.max(0.84, Math.min(1.26, width / 128));

      // Rope midpoint Y: +100 (Red wins) pulls knot UP to 24%; -100 (Blue wins) pulls knot DOWN to 76%
      const knotY = height * (0.5 - (state.displayPosition / 100) * 0.26);
      const topKoY = height * 0.24;
      const botKoY = height * 0.76;

      const redFever = state.topCpm >= FEVER_CPM_THRESHOLD;
      const blueFever = state.bottomCpm >= FEVER_CPM_THRESHOLD;
      const redDanger = state.displayPosition <= -42; // Red getting dragged into Blue's mud zone
      const blueDanger = state.displayPosition >= 42; // Blue getting dragged into Red's mud zone

      // Consume pull events -> dust puffs at feet of pulling athletes
      while (state.pendingPulls.length > 0) {
        const side = state.pendingPulls.pop()!;
        ropeShake = Math.min(1, ropeShake + 0.55);
        if (side === 'top') {
          topHeave = 1;
          spawnDust(cx, knotY - 40 * scale, 'top', redFever ? 7 : 5, false);
        } else {
          bottomHeave = 1;
          spawnDust(cx, knotY + 40 * scale, 'bottom', blueFever ? 7 : 5, false);
        }
      }

      // Continuous mud splashes when a losing team is skidding inside the danger zone
      if (state.isPlaying && (redDanger || blueDanger)) {
        mudSplashTimer += dt;
        if (mudSplashTimer >= 0.09) {
          mudSplashTimer = 0;
          if (redDanger) {
            spawnDust(cx, knotY - 28 * scale, 'bottom', 4, true);
          }
          if (blueDanger) {
            spawnDust(cx, knotY + 28 * scale, 'top', 4, true);
          }
        }
      }

      // Decay springs smoothly
      topHeave = Math.max(0, topHeave - dt * 5.2);
      bottomHeave = Math.max(0, bottomHeave - dt * 5.2);
      ropeShake = Math.max(0, ropeShake - dt * 4.5);

      // 1. Stadium Track Floor Background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#2C0A16');
      bgGrad.addColorStop(0.24, '#1B0D16');
      bgGrad.addColorStop(0.47, '#131720');
      bgGrad.addColorStop(0.53, '#131720');
      bgGrad.addColorStop(0.76, '#0E1B38');
      bgGrad.addColorStop(1, '#091E48');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Endzone Turf Highlights (Red Top Endzone / Blue Bottom Endzone)
      ctx.fillStyle = 'rgba(244, 63, 94, 0.1)';
      ctx.fillRect(0, 0, width, topKoY);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.1)';
      ctx.fillRect(0, botKoY, width, height - botKoY);

      // Track lane guidelines
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(width * 0.1, 0);
      ctx.lineTo(width * 0.1, height);
      ctx.moveTo(width * 0.9, 0);
      ctx.lineTo(width * 0.9, height);
      ctx.stroke();

      // 2. Mud Pit / Hazard Striped Danger Zones just in front of KO victory lines
      const stripH = Math.round(18 * scale);
      drawMudDangerStrip(
        topKoY,
        stripH,
        'rgba(251, 113, 133, 0.28)',
        blueDanger,
        animClock,
      );
      drawMudDangerStrip(
        botKoY - stripH,
        stripH,
        'rgba(96, 165, 250, 0.28)',
        redDanger,
        animClock,
      );

      // 3. KO Victory Goal Lines & Center Chalk Line
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;

      // Top Red Victory Line
      ctx.strokeStyle = state.koEnabled
        ? 'rgba(251, 113, 133, 0.85)'
        : 'rgba(251, 113, 133, 0.35)';
      ctx.beginPath();
      ctx.moveTo(4, topKoY);
      ctx.lineTo(width - 4, topKoY);
      ctx.stroke();

      // Bottom Blue Victory Line
      ctx.strokeStyle = state.koEnabled
        ? 'rgba(96, 165, 250, 0.85)'
        : 'rgba(96, 165, 250, 0.35)';
      ctx.beginPath();
      ctx.moveTo(4, botKoY);
      ctx.lineTo(width - 4, botKoY);
      ctx.stroke();
      ctx.restore();

      // Crisp Center 50% Chalk Line
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.48)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, height * 0.5);
      ctx.lineTo(width - 4, height * 0.5);
      ctx.stroke();

      // Track Goal Labels
      ctx.save();
      ctx.font = `700 ${Math.round(10 * scale)}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(253, 164, 175, 0.95)';
      ctx.fillText(state.koEnabled ? '紅勝線 · 決勝區' : '紅方拉區', cx, topKoY - 6);
      ctx.fillStyle = 'rgba(147, 197, 253, 0.95)';
      ctx.fillText(state.koEnabled ? '藍勝線 · 決勝區' : '藍方拉區', cx, botKoY + 14);
      ctx.restore();

      // 4. Endzone Cheerleader Squads + High-Speed Fever Cheer Banners
      const topCheerY = Math.max(54, topKoY * 0.52);
      const botCheerY = Math.min(height - 54, botKoY + (height - botKoY) * 0.52);
      const cheerScale = scale * 0.92;
      if (width >= 132) {
        drawCheerleader(
          width * 0.28,
          topCheerY,
          'top',
          state.topCpm,
          state.topPressed,
          state.displayPosition > 2,
          redFever,
          animClock,
          cheerScale,
        );
        drawCheerleader(
          width * 0.72,
          topCheerY,
          'top',
          state.topCpm,
          state.topPressed,
          state.displayPosition > 2,
          redFever,
          animClock + 0.9,
          cheerScale,
        );
        drawCheerleader(
          width * 0.28,
          botCheerY,
          'bottom',
          state.bottomCpm,
          state.bottomPressed,
          state.displayPosition < -2,
          blueFever,
          animClock,
          cheerScale,
        );
        drawCheerleader(
          width * 0.72,
          botCheerY,
          'bottom',
          state.bottomCpm,
          state.bottomPressed,
          state.displayPosition < -2,
          blueFever,
          animClock + 0.9,
          cheerScale,
        );
      } else {
        drawCheerleader(
          cx,
          topCheerY,
          'top',
          state.topCpm,
          state.topPressed,
          state.displayPosition > 2,
          redFever,
          animClock,
          cheerScale,
        );
        drawCheerleader(
          cx,
          botCheerY,
          'bottom',
          state.bottomCpm,
          state.bottomPressed,
          state.displayPosition < -2,
          blueFever,
          animClock,
          cheerScale,
        );
      }

      if (redFever) {
        drawFeverSign(cx, topKoY - 36 * scale, 'top', animClock, scale * 0.92);
      }
      if (blueFever) {
        drawFeverSign(cx, botKoY + 40 * scale, 'bottom', animClock, scale * 0.92);
      }

      // 5. Draw Taut Vibrating Tug-of-War Rope
      const ropeTopY = Math.max(16, knotY - 134 * scale);
      const ropeBotY = Math.min(height - 16, knotY + 134 * scale);
      const shakeAmp =
        ropeShake * 3.8 +
        (Math.abs(state.displayPosition) > 65 ? 2.4 : 0) +
        (state.topPressed && state.bottomPressed ? 1.5 : 0) +
        (state.isCountdown ? 0.9 : 0);
      const vibrateX = Math.sin(animClock * 54) * shakeAmp;

      // Golden/team tension glow on rope during Fever or intense tug
      if (redFever || blueFever || state.topCpm + state.bottomCpm > 220) {
        ctx.strokeStyle =
          redFever && blueFever
            ? 'rgba(250, 204, 21, 0.55)'
            : state.displayPosition > 4
              ? 'rgba(244, 63, 94, 0.52)'
              : state.displayPosition < -4
                ? 'rgba(59, 130, 246, 0.52)'
                : 'rgba(250, 204, 21, 0.42)';
        ctx.lineWidth = 11 * scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, ropeTopY);
        ctx.quadraticCurveTo(cx + vibrateX * 1.3, knotY, cx, ropeBotY);
        ctx.stroke();
      }

      // Main hemp braided rope
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 6 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, ropeTopY);
      ctx.quadraticCurveTo(cx + vibrateX, knotY, cx, ropeBotY);
      ctx.stroke();

      // Braided fiber highlights
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2.2 * scale;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, ropeTopY + 4);
      ctx.quadraticCurveTo(cx + vibrateX, knotY, cx, ropeBotY - 4);
      ctx.stroke();
      ctx.setLineDash([]);

      // 6. Draw Biomechanically Accurate Two-Handed Red & Blue Athletes
      const redSkidding = state.displayPosition <= -18;
      const blueSkidding = state.displayPosition >= 18;

      // Two Red athletes (top, facing DOWN with both eyes, outer hand front / inner hand back)
      drawAthlete(
        cx + vibrateX * 0.3,
        knotY - 42 * scale,
        'top',
        scale,
        topHeave,
        state.topPressed,
        redSkidding,
        redFever,
        state.isCountdown,
        -1,
        animClock,
      );
      drawAthlete(
        cx + vibrateX * 0.15,
        knotY - 94 * scale,
        'top',
        scale * 0.94,
        topHeave,
        state.topPressed,
        redSkidding,
        redFever,
        state.isCountdown,
        1,
        animClock + 0.7,
      );

      // Two Blue athletes (bottom, facing UP with both eyes, outer hand front / inner hand back)
      drawAthlete(
        cx + vibrateX * 0.3,
        knotY + 42 * scale,
        'bottom',
        scale,
        bottomHeave,
        state.bottomPressed,
        blueSkidding,
        blueFever,
        state.isCountdown,
        1,
        animClock,
      );
      drawAthlete(
        cx + vibrateX * 0.15,
        knotY + 94 * scale,
        'bottom',
        scale * 0.94,
        bottomHeave,
        state.bottomPressed,
        blueSkidding,
        blueFever,
        state.isCountdown,
        -1,
        animClock + 0.7,
      );

      // 7. Center Tug-of-War Ribbon Knot Flag
      const knotX = cx + vibrateX * 0.65;
      const flagDir =
        state.displayPosition > 2 ? -1 : state.displayPosition < -2 ? 1 : 0;

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(knotX - 9.5 * scale, knotY - 4.5 * scale, 19 * scale, 9 * scale, 4);
      ctx.fill();

      ctx.fillStyle =
        state.displayPosition > 2
          ? '#F43F5E'
          : state.displayPosition < -2
            ? '#3B82F6'
            : '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(knotX + 6 * scale, knotY - 3.5 * scale);
      ctx.lineTo(
        knotX + 26 * scale,
        knotY + (flagDir * 5.5 + Math.sin(animClock * 24) * 3) * scale,
      );
      ctx.lineTo(knotX + 6 * scale, knotY + 4 * scale);
      ctx.closePath();
      ctx.fill();

      // 8. Blocked-finger "!" warning badge
      const drawBlockedAlert = (yPos: number) => {
        ctx.save();
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(cx, yPos, 10.5 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0F1115';
        ctx.font = `900 ${Math.round(13 * scale)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', cx, yPos + 0.5);
        ctx.restore();
      };

      const topBlockedActive =
        state.topBlockedAtMs > 0 && now - state.topBlockedAtMs < 420;
      const botBlockedActive =
        state.bottomBlockedAtMs > 0 && now - state.bottomBlockedAtMs < 420;
      if (topBlockedActive) drawBlockedAlert(knotY - 64 * scale);
      if (botBlockedActive) drawBlockedAlert(knotY + 64 * scale);

      // 9. Update & draw dust puffs & mud splashes
      let hasActiveParticles = false;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        hasActiveParticles = true;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
        const alpha = p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha * 0.88;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * (1.25 - alpha * 0.4), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const posChanged = Math.abs(state.displayPosition - lastRenderedPos) > 0.02;
      const pressChanged =
        state.topPressed !== lastTopPressed ||
        state.bottomPressed !== lastBotPressed;
      lastRenderedPos = state.displayPosition;
      lastTopPressed = state.topPressed;
      lastBotPressed = state.bottomPressed;

      const needsMoreFrames =
        hasActiveParticles ||
        topHeave > 0.01 ||
        bottomHeave > 0.01 ||
        ropeShake > 0.01 ||
        topBlockedActive ||
        botBlockedActive ||
        posChanged ||
        pressChanged ||
        (state.isPlaying &&
          (state.topCpm > 0 || state.bottomCpm > 0 || redDanger || blueDanger));

      if (needsMoreFrames) {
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
      width = Math.max(88, container.clientWidth);
      height = Math.max(200, container.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lastRenderedPos = NaN;
      requestDraw();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      sharedRef.current.requestDraw = () => {};
    };
  }, [sharedRef]);

  return (
    <aside
      ref={containerRef}
      aria-label="即時拔河戰況賽道"
      data-testid="tug-of-war-track"
      className="relative z-20 w-[104px] sm:w-[168px] md:w-[196px] h-full shrink-0 border-l border-white/15 bg-[#11141C] overflow-hidden pointer-events-none select-none"
    >
      <canvas ref={canvasRef} className="block w-full h-full" aria-hidden="true" />
    </aside>
  );
}
