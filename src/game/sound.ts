import type { PlayerId } from './types';

// Minimal 44-byte silent PCM WAV (1 sample, 8kHz mono) to switch iOS WebKit
// out of the muted-by-ringer-switch Ambient session into Playback session.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: {
    type: string;
  };
}

/**
 * Procedural Web Audio synthesizer tailored for iPhone & iPad Safari touch gameplay.
 * - Configures iOS 17+ AudioSession ('playback') and legacy silent-WAV unlock so
 *   sounds work reliably on iPhone even when the side Silent switch is on.
 * - Handles both 'suspended' and iOS 'interrupted' AudioContext states.
 * - Uses a master compressor and phone-speaker-friendly frequencies so PRESS,
 *   RELEASE, and BLOCKED sounds stay crisp and unmistakably distinct.
 */
class ArcadeSoundEngine {
  private ctx: AudioContext | null = null;
  private masterOut: AudioNode | null = null;
  private muted = false;
  private htmlAudioUnlocked = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) {
      this.unlock();
    }
    return this.muted;
  }

  private configureIosPlaybackSession(): void {
    if (typeof navigator !== 'undefined') {
      try {
        const nav = navigator as NavigatorWithAudioSession;
        if (nav.audioSession && nav.audioSession.type !== 'playback') {
          nav.audioSession.type = 'playback';
        }
      } catch {
        // Unsupported browser or restricted context
      }
    }

    if (!this.htmlAudioUnlocked && typeof Audio !== 'undefined') {
      this.htmlAudioUnlocked = true;
      try {
        const el = new Audio(SILENT_WAV_DATA_URI);
        el.setAttribute('playsinline', 'true');
        el.volume = 0.01;
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            this.htmlAudioUnlocked = false;
          });
        }
      } catch {
        this.htmlAudioUnlocked = false;
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.12, this.ctx.currentTime);
      compressor.connect(this.ctx.destination);
      this.masterOut = compressor;
    }

    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  private getOutput(): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    return this.masterOut ?? ctx.destination;
  }

  /**
   * Must be invoked inside trusted iOS user gestures (touchstart / touchend / click).
   */
  public unlock(): void {
    if (this.muted) return;
    this.configureIosPlaybackSession();
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      if (ctx.state !== 'running') {
        void ctx.resume().catch(() => {});
      }
      // Play 1-sample silent buffer synchronously inside the gesture to unlock iOS WebKit
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Safe fallback
    }
  }

  private scheduleWhenReady(fn: (ctx: AudioContext, out: AudioNode) => void): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;

    if (ctx.state === 'running') {
      fn(ctx, out);
    } else {
      void ctx
        .resume()
        .then(() => {
          if (!this.muted && ctx.state === 'running') {
            fn(ctx, out);
          }
        })
        .catch(() => {});
    }
  }

  /**
   * Helper: authentic sports referee pea-whistle tone with rapid trill modulation.
   */
  private triggerWhistle(
    ctx: AudioContext,
    out: AudioNode,
    startTime: number,
    duration: number,
    baseFreq = 2780,
    peakGain = 0.22,
  ): void {
    const carrier = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(baseFreq * 0.94, startTime);
    carrier.frequency.exponentialRampToValueAtTime(baseFreq, startTime + 0.025);

    // Classic sports pea-whistle warble (~32 Hz trill)
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(32, startTime);
    lfoGain.gain.setValueAtTime(140, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(carrier.frequency);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
    gain.gain.setValueAtTime(peakGain * 0.92, Math.max(startTime + 0.02, startTime + duration - 0.035));
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    carrier.connect(gain);
    gain.connect(out);
    carrier.start(startTime);
    lfo.start(startTime);
    carrier.stop(startTime + duration + 0.02);
    lfo.stop(startTime + duration + 0.02);
  }

  /**
   * Tactile tug-of-war PRESS: firm boot-brace thump + taut braided-rope pull snap.
   */
  public playPress(player: PlayerId, cpm = 0): void {
    this.scheduleWhenReady((ctx, out) => {
      const now = ctx.currentTime;
      const tensionBoost = Math.min(1.22, 1 + (cpm / 560) * 0.18);
      const jitter = 0.97 + Math.random() * 0.06;

      // 1. Punchy boot-brace / stadium drum thump (warm, physical, phone-audible)
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'triangle';
      const startFreq = (player === 'top' ? 320 : 255) * tensionBoost * jitter;
      const endFreq = (player === 'top' ? 135 : 108) * jitter;

      bodyOsc.frequency.setValueAtTime(startFreq, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.065);

      bodyGain.gain.setValueAtTime(0.001, now);
      bodyGain.gain.linearRampToValueAtTime(0.46, now + 0.005);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(out);
      bodyOsc.start(now);
      bodyOsc.stop(now + 0.09);

      // 2. Taut hemp-rope strain snap (filtered woody resonance, non-sci-fi)
      const snapOsc = ctx.createOscillator();
      const snapFilter = ctx.createBiquadFilter();
      const snapGain = ctx.createGain();
      snapOsc.type = 'sawtooth';
      snapOsc.frequency.setValueAtTime((player === 'top' ? 760 : 620) * tensionBoost, now);
      snapOsc.frequency.exponentialRampToValueAtTime(290, now + 0.026);

      snapFilter.type = 'bandpass';
      snapFilter.frequency.setValueAtTime(player === 'top' ? 1250 : 980, now);
      snapFilter.Q.setValueAtTime(2.2, now);

      snapGain.gain.setValueAtTime(0.22, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

      snapOsc.connect(snapFilter);
      snapFilter.connect(snapGain);
      snapGain.connect(out);
      snapOsc.start(now);
      snapOsc.stop(now + 0.038);
    });
  }

  /**
   * Crisp light hand-regrip RELEASE tick so players clearly hear grip reset.
   */
  public playRelease(player: PlayerId): void {
    this.scheduleWhenReady((ctx, out) => {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const startFreq = player === 'top' ? 780 : 640;
      const endFreq = player === 'top' ? 1120 : 920;

      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.03);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.045);
    });
  }

  /**
   * Muted dull thud when a second finger touches down before releasing the first.
   */
  public playBlocked(): void {
    this.scheduleWhenReady((ctx, out) => {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.linearRampToValueAtTime(135, now + 0.05);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.07);
    });
  }

  /**
   * Short referee ready cue during the 2-second pre-start countdown
   * (step 2 = "各就各位", step 1 = "預備——").
   */
  public playReadyBeep(step: 2 | 1): void {
    this.scheduleWhenReady((ctx, out) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const freq = step === 2 ? 660 : 880;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.16);
    });
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * Sports-day starter pistol ("BANG!") — crisp highpassed crack + punchy low thump.
   */
  public playStartGun(): void {
    this.scheduleWhenReady((ctx, out) => {
      const now = ctx.currentTime;

      // 1. High-energy starter pistol crack (band/highpass filtered white noise)
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.28);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(950, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.62, now + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.26);

      // 2. Punchy 120 -> 40Hz percussion thump
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(140, now);
      thump.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      tGain.gain.setValueAtTime(0.001, now);
      tGain.gain.linearRampToValueAtTime(0.68, now + 0.004);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      thump.connect(tGain);
      tGain.connect(out);
      thump.start(now);
      thump.stop(now + 0.2);
    });
  }

  /**
   * Comical mud puddle plop/splash when the losing team slides into the center pit.
   */
  public playMudSplash(): void {
    this.scheduleWhenReady((ctx, out) => {
      const now = ctx.currentTime;

      // Wet filtered splash burst
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.34);
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(720, now);
      lp.frequency.exponentialRampToValueAtTime(240, now + 0.28);
      lp.Q.setValueAtTime(1.4, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.36, now + 0.015);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      noise.connect(lp);
      lp.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.34);

      // Cartoon "plop" bubble pitch drop
      const plop = ctx.createOscillator();
      const pGain = ctx.createGain();
      plop.type = 'sine';
      plop.frequency.setValueAtTime(340, now);
      plop.frequency.exponentialRampToValueAtTime(110, now + 0.09);
      plop.frequency.exponentialRampToValueAtTime(260, now + 0.17);
      pGain.gain.setValueAtTime(0.001, now);
      pGain.gain.linearRampToValueAtTime(0.28, now + 0.01);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      plop.connect(pGain);
      pGain.connect(out);
      plop.start(now);
      plop.stop(now + 0.2);
    });
  }

  /**
   * Referee starting whistle ("嘟——!") to launch the tug-of-war match.
   */
  public playStartBurst(): void {
    this.scheduleWhenReady((ctx, out) => {
      const now = ctx.currentTime;
      this.triggerWhistle(ctx, out, now, 0.36, 2860, 0.25);
    });
  }

  public playCountdownTick(secRemaining: number): void {
    this.scheduleWhenReady((ctx, out) => {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const isFinalThree = secRemaining <= 3;
      const isFinalFive = secRemaining <= 5;

      osc.type = isFinalThree ? 'triangle' : 'sine';
      const freq =
        secRemaining === 1
          ? 1318.5
          : isFinalThree
            ? 1046.5
            : isFinalFive
              ? 880
              : 740;
      const peakGain = isFinalThree ? 0.34 : isFinalFive ? 0.27 : 0.22;
      const duration = isFinalThree ? 0.13 : 0.095;

      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + duration + 0.015);
    });
  }

  public playLeadFlip(): void {
    this.scheduleWhenReady((ctx, out) => {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(460, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.085);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.11);
    });
  }

  /**
   * Sports day finish: referee triple whistle ("嘟！嘟！嘟——！") + crowd cheer swell + victory chord.
   */
  public playVictory(isKo: boolean, isDraw = false): void {
    this.scheduleWhenReady((ctx, out) => {
      const now = ctx.currentTime;

      // Triple referee end-of-match whistle
      this.triggerWhistle(ctx, out, now, 0.11, 2760, 0.2);
      this.triggerWhistle(ctx, out, now + 0.15, 0.11, 2820, 0.2);
      this.triggerWhistle(ctx, out, now + 0.3, 0.34, 2940, 0.24);

      if (!isDraw) {
        // Warm retro crowd cheer swell (bandpass filtered noise)
        const cheer = ctx.createBufferSource();
        cheer.buffer = this.createNoiseBuffer(ctx, 1.25);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1150, now + 0.32);
        bp.frequency.linearRampToValueAtTime(1450, now + 0.85);
        bp.Q.setValueAtTime(0.9, now + 0.32);
        const cGain = ctx.createGain();
        cGain.gain.setValueAtTime(0.001, now + 0.32);
        cGain.gain.linearRampToValueAtTime(0.22, now + 0.56);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
        cheer.connect(bp);
        bp.connect(cGain);
        cGain.connect(out);
        cheer.start(now + 0.32);
        cheer.stop(now + 1.55);
      }

      const chord = isDraw
        ? [392.0, 440.0, 493.88]
        : isKo
          ? [523.25, 659.25, 783.99, 1046.5]
          : [440.0, 554.37, 659.25, 880.0];

      chord.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === chord.length - 1 ? 'triangle' : 'square';
        const t = now + 0.32 + i * 0.06;
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(osc.type === 'square' ? 0.11 : 0.2, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.52);

        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.55);
      });
    });
  }
}

export const soundEngine = new ArcadeSoundEngine();
