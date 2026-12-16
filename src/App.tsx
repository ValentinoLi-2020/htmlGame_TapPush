import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArenaCanvas,
  type ArenaCanvasSharedState,
} from './components/ArenaCanvas';
import { CenterHud } from './components/CenterHud';
import { PauseModal } from './components/PauseModal';
import { PlayerPad } from './components/PlayerPad';
import { ResultsModal } from './components/ResultsModal';
import {
  StageCanvas,
  type StageSharedState,
} from './components/StageCanvas';
import { TitleOverlay } from './components/TitleOverlay';
import {
  clearAllPointers,
  computeLeadStats,
  createMatchState,
  handlePointerDown,
  handlePointerUp,
  startNewMatch,
  stepMatch,
} from './game/engine';
import { soundEngine } from './game/sound';
import type {
  GamePhase,
  LeadStats,
  MatchResult,
  MatchSettings,
  MatchState,
  PlayerId,
} from './game/types';

interface HudSnapshot {
  phase: GamePhase;
  settings: MatchSettings;
  preStartSec: number;
  remainingSec: number;
  displayPosition: number;
  topPressed: boolean;
  bottomPressed: boolean;
  topBlockedFlash: boolean;
  bottomBlockedFlash: boolean;
  topCpm: number;
  bottomCpm: number;
  topTaps: number;
  bottomTaps: number;
  topBlocked: number;
  bottomBlocked: number;
  lead: LeadStats;
  sessionScore: { top: number; bottom: number; draws: number };
  result: MatchResult | null;
}

const KEY_POINTER_BASE = -1000;
const TOP_KEYS = new Set(['KeyW', 'KeyA', 'KeyQ']);
const BOTTOM_KEYS = new Set(['ArrowUp', 'Space', 'KeyL']);
const FACE_TO_FACE_STORAGE_KEY = 'tap-push-face-to-face';

function readInitialQueryOptions(): { autostart: boolean; durationSec: number } {
  if (typeof window === 'undefined') {
    return { autostart: false, durationSec: 30 };
  }
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const rawDuration = Number(params.get('duration'));
  const durationSec =
    Number.isFinite(rawDuration) && rawDuration >= 2 && rawDuration <= 180
      ? Math.round(rawDuration)
      : 30;
  return { autostart, durationSec };
}

function readInitialFaceToFace(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(FACE_TO_FACE_STORAGE_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch {
    // Ignore storage restriction
  }
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return true;
  }
}

function buildHudSnapshot(state: MatchState, nowMs: number): HudSnapshot {
  const lead = computeLeadStats(state.displayPosition);
  return {
    phase: state.phase,
    settings: { ...state.settings },
    preStartSec: state.preStartRemainingMs / 1000,
    remainingSec: state.remainingMs / 1000,
    displayPosition: state.displayPosition,
    topPressed: state.players.top.isPressed,
    bottomPressed: state.players.bottom.isPressed,
    topBlockedFlash:
      state.players.top.lastBlockedAtMs > 0 &&
      nowMs - state.players.top.lastBlockedAtMs < 420,
    bottomBlockedFlash:
      state.players.bottom.lastBlockedAtMs > 0 &&
      nowMs - state.players.bottom.lastBlockedAtMs < 420,
    topCpm: state.players.top.currentCpm,
    bottomCpm: state.players.bottom.currentCpm,
    topTaps: state.players.top.validTaps,
    bottomTaps: state.players.bottom.validTaps,
    topBlocked: state.players.top.blockedTaps,
    bottomBlocked: state.players.bottom.blockedTaps,
    lead,
    sessionScore: { ...state.sessionScore },
    result: state.result,
  };
}

export default function App() {
  const initialOptsRef = useRef(readInitialQueryOptions());

  const matchRef = useRef<MatchState>(
    (() => {
      const base = createMatchState({
        durationSec: initialOptsRef.current.durationSec,
        koEnabled: true,
      });
      return initialOptsRef.current.autostart ? startNewMatch(base) : base;
    })(),
  );

  const canvasSharedRef = useRef<ArenaCanvasSharedState>({
    displayPosition: 0,
    topCpm: 0,
    bottomCpm: 0,
    koEnabled: true,
    isUrgent: false,
    pendingImpacts: [],
    requestDraw: () => {},
  });

  const stageSharedRef = useRef<StageSharedState>({
    phase: matchRef.current.phase,
    preStartRemainingMs: matchRef.current.preStartRemainingMs,
    remainingMs: matchRef.current.remainingMs,
    displayPosition: matchRef.current.displayPosition,
    koEnabled: matchRef.current.settings.koEnabled,
    teams: {
      top: {
        pressed: false,
        cpm: 0,
        lastPressAtMs: -1,
        lastReleaseAtMs: -1,
        lastBlockedAtMs: -1,
      },
      bottom: {
        pressed: false,
        cpm: 0,
        lastPressAtMs: -1,
        lastReleaseAtMs: -1,
        lastBlockedAtMs: -1,
      },
    },
    winner: null,
    startedAtMs: 0,
    endedAtMs: 0,
    pendingPulls: [],
    requestDraw: () => {},
  });

  const [hud, setHud] = useState<HudSnapshot>(() =>
    buildHudSnapshot(matchRef.current, performance.now()),
  );
  const [faceToFace, setFaceToFace] = useState<boolean>(readInitialFaceToFace);
  const [resultsVisible, setResultsVisible] = useState(false);
  const [muted, setMuted] = useState(false);
  const [goFlashKey, setGoFlashKey] = useState(0);
  const [fullscreenSupported] = useState(() =>
    typeof document !== 'undefined' &&
    Boolean(
      document.fullscreenEnabled ||
        (document as Document & { webkitFullscreenEnabled?: boolean })
          .webkitFullscreenEnabled,
    ),
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  const syncSharedVisualRefs = useCallback((state: MatchState) => {
    canvasSharedRef.current.displayPosition = state.displayPosition;
    canvasSharedRef.current.topCpm = state.players.top.currentCpm;
    canvasSharedRef.current.bottomCpm = state.players.bottom.currentCpm;
    canvasSharedRef.current.koEnabled = state.settings.koEnabled;
    canvasSharedRef.current.isUrgent =
      state.phase === 'playing' &&
      state.remainingMs <= 10000 &&
      state.remainingMs > 0;

    const st = stageSharedRef.current;
    st.phase = state.phase;
    st.preStartRemainingMs = state.preStartRemainingMs;
    st.remainingMs = state.remainingMs;
    st.displayPosition = state.displayPosition;
    st.koEnabled = state.settings.koEnabled;
    st.winner = state.result?.winner ?? null;

    st.teams.top.pressed = state.players.top.isPressed;
    st.teams.top.cpm = state.players.top.currentCpm;
    st.teams.top.lastPressAtMs = state.players.top.lastPressAtMs;
    st.teams.top.lastReleaseAtMs = state.players.top.lastReleaseAtMs;
    st.teams.top.lastBlockedAtMs = state.players.top.lastBlockedAtMs;

    st.teams.bottom.pressed = state.players.bottom.isPressed;
    st.teams.bottom.cpm = state.players.bottom.currentCpm;
    st.teams.bottom.lastPressAtMs = state.players.bottom.lastPressAtMs;
    st.teams.bottom.lastReleaseAtMs = state.players.bottom.lastReleaseAtMs;
    st.teams.bottom.lastBlockedAtMs = state.players.bottom.lastBlockedAtMs;
  }, []);

  const syncHudImmediate = useCallback(() => {
    const now = performance.now();
    const state = matchRef.current;
    syncSharedVisualRefs(state);
    canvasSharedRef.current.requestDraw();
    stageSharedRef.current.requestDraw();
    setHud(buildHudSnapshot(state, now));
  }, [syncSharedVisualRefs]);

  // Mirror state machine phase to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = hud.phase;
  }, [hud.phase]);

  // Play ~1.6s finale cinematic (referee whistle, mud splash, victory cheer) before showing ResultsModal
  useEffect(() => {
    if (hud.phase !== 'gameover' || !hud.result) {
      setResultsVisible(false);
      return;
    }
    const isDraw = hud.result.winner === 'draw';
    const splashTimer = !isDraw
      ? window.setTimeout(() => soundEngine.playMudSplash(), 350)
      : undefined;
    const modalTimer = window.setTimeout(() => setResultsVisible(true), 1600);
    return () => {
      if (splashTimer !== undefined) window.clearTimeout(splashTimer);
      window.clearTimeout(modalTimer);
    };
  }, [hud.phase, hud.result]);

  // Reliably unlock iOS / iPhone Safari Web Audio on trusted touch/click gestures
  useEffect(() => {
    const unlockAudio = () => {
      soundEngine.unlock();
    };
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    window.addEventListener('touchend', unlockAudio, { passive: true });
    window.addEventListener('click', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('touchend', unlockAudio);
      window.removeEventListener('click', unlockAudio);
    };
  }, []);

  // Track Fullscreen changes (Android Chrome / iPadOS Safari / Desktop)
  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  // Block pull-to-refresh and vertical swipe drift during active gameplay & countdown
  useEffect(() => {
    if (hud.phase !== 'playing' && hud.phase !== 'countdown') return;
    const preventDrag = (e: TouchEvent) => {
      if (e.cancelable) {
        e.preventDefault();
      }
    };
    document.addEventListener('touchmove', preventDrag, { passive: false });
    return () => {
      document.removeEventListener('touchmove', preventDrag);
    };
  }, [hud.phase]);

  const handleStartMatch = useCallback(() => {
    soundEngine.unlock();
    const now = performance.now();
    clearAllPointers(matchRef.current, now);
    matchRef.current = startNewMatch(matchRef.current, undefined, true);
    canvasSharedRef.current.pendingImpacts.length = 0;
    stageSharedRef.current.pendingPulls.length = 0;
    stageSharedRef.current.startedAtMs = 0;
    stageSharedRef.current.endedAtMs = 0;
    stageSharedRef.current.winner = null;
    setResultsVisible(false);
    document.body.dataset.state = 'countdown';
    // Play initial "各就各位" ready cue; starter pistol fires 2s later!
    soundEngine.playReadyBeep(2);
    syncHudImmediate();
  }, [syncHudImmediate]);

  const handlePause = useCallback(() => {
    const state = matchRef.current;
    if (state.phase !== 'playing') return;
    clearAllPointers(state, performance.now());
    state.phase = 'paused';
    document.body.dataset.state = 'paused';
    syncHudImmediate();
  }, [syncHudImmediate]);

  const handleResume = useCallback(() => {
    const state = matchRef.current;
    if (state.phase !== 'paused') return;
    clearAllPointers(state, performance.now());
    state.phase = 'playing';
    document.body.dataset.state = 'playing';
    syncHudImmediate();
  }, [syncHudImmediate]);

  const handleBackToTitle = useCallback(() => {
    const prev = matchRef.current;
    clearAllPointers(prev, performance.now());
    matchRef.current = createMatchState(prev.settings, prev.sessionScore);
    stageSharedRef.current.startedAtMs = 0;
    stageSharedRef.current.endedAtMs = 0;
    stageSharedRef.current.winner = null;
    setResultsVisible(false);
    document.body.dataset.state = 'title';
    syncHudImmediate();
  }, [syncHudImmediate]);

  const handleChangeDuration = useCallback(
    (sec: number) => {
      const state = matchRef.current;
      state.settings.durationSec = sec;
      state.remainingMs = sec * 1000;
      syncHudImmediate();
    },
    [syncHudImmediate],
  );

  const handleToggleKo = useCallback(() => {
    const state = matchRef.current;
    state.settings.koEnabled = !state.settings.koEnabled;
    syncHudImmediate();
  }, [syncHudImmediate]);

  const handleToggleFaceToFace = useCallback(() => {
    setFaceToFace((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(FACE_TO_FACE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const handleResetSession = useCallback(() => {
    matchRef.current.sessionScore = { top: 0, bottom: 0, draws: 0 };
    syncHudImmediate();
  }, [syncHudImmediate]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) {
          void doc.exitFullscreen().catch(() => {});
        } else if (doc.webkitExitFullscreen) {
          doc.webkitExitFullscreen();
        }
      } else if (root.requestFullscreen) {
        void root.requestFullscreen().catch(() => {});
      } else if (root.webkitRequestFullscreen) {
        root.webkitRequestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  }, []);

  const processDown = useCallback(
    (
      player: PlayerId,
      pointerId: number,
      xNorm: number,
      yNorm: number,
    ) => {
      const state = matchRef.current;
      if (state.phase !== 'playing' && state.phase !== 'countdown') return;
      soundEngine.unlock();
      const now = performance.now();
      const res = handlePointerDown(state, player, pointerId, now);

      if (res.outcome === 'pressed') {
        soundEngine.playPress(player, res.currentCpm);
        canvasSharedRef.current.pendingImpacts.push({
          player,
          xNorm,
          yNorm,
          blocked: false,
        });
        stageSharedRef.current.pendingPulls.push(player);
        if (res.leaderChanged) {
          soundEngine.playLeadFlip();
        }
        if (res.triggeredKo) {
          clearAllPointers(state, now);
          stageSharedRef.current.endedAtMs = now;
          stageSharedRef.current.winner = state.result?.winner ?? null;
          document.body.dataset.state = 'gameover';
          soundEngine.playVictory(true, state.result?.winner === 'draw');
        }
        syncHudImmediate();
      } else if (res.outcome === 'blocked') {
        soundEngine.playBlocked();
        canvasSharedRef.current.pendingImpacts.push({
          player,
          xNorm,
          yNorm,
          blocked: true,
        });
        syncHudImmediate();
      }
    },
    [syncHudImmediate],
  );

  const processUp = useCallback(
    (player: PlayerId, pointerId: number) => {
      const state = matchRef.current;
      const now = performance.now();
      const res = handlePointerUp(state, player, pointerId, now);
      if (res.outcome === 'released') {
        if (state.phase === 'playing') {
          soundEngine.playRelease(player);
        }
        syncHudImmediate();
      }
    },
    [syncHudImmediate],
  );

  const onPadPointerDown = useCallback(
    (
      player: PlayerId,
      pointerId: number,
      clientX: number,
      clientY: number,
    ) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      processDown(player, pointerId, clientX / w, clientY / h);
    },
    [processDown],
  );

  const onPadPointerUp = useCallback(
    (player: PlayerId, pointerId: number) => {
      processUp(player, pointerId);
    },
    [processUp],
  );

  // Run simulation loop strictly during pre-start countdown or active playing
  useEffect(() => {
    if (hud.phase !== 'playing' && hud.phase !== 'countdown') return;

    let rafId = 0;
    let lastTime = performance.now();
    let hudAccumulator = 0;

    const tick = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const state = matchRef.current;
      if (state.phase !== 'playing' && state.phase !== 'countdown') return;

      const prevPos = state.displayPosition;
      const stepRes = stepMatch(state, dtSec, now);

      syncSharedVisualRefs(state);

      if (stepRes.preStartBeepStep === 1) {
        soundEngine.playReadyBeep(1);
        setHud(buildHudSnapshot(state, now));
      }

      if (stepRes.startedFromCountdown) {
        document.body.dataset.state = 'playing';
        stageSharedRef.current.startedAtMs = now;
        soundEngine.playStartGun();
        setGoFlashKey((k) => k + 1);
        canvasSharedRef.current.requestDraw();
        stageSharedRef.current.requestDraw();
        setHud(buildHudSnapshot(state, now));
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (
        Math.abs(state.displayPosition - prevPos) > 0.01 ||
        canvasSharedRef.current.isUrgent
      ) {
        canvasSharedRef.current.requestDraw();
      }

      if (stepRes.countdownTickSec !== null) {
        soundEngine.playCountdownTick(stepRes.countdownTickSec);
      }

      if (stepRes.finishedByTimeout) {
        clearAllPointers(state, now);
        stageSharedRef.current.endedAtMs = now;
        stageSharedRef.current.winner = state.result?.winner ?? null;
        document.body.dataset.state = 'gameover';
        soundEngine.playVictory(false, state.result?.winner === 'draw');
        syncSharedVisualRefs(state);
        canvasSharedRef.current.requestDraw();
        stageSharedRef.current.requestDraw();
        setHud(buildHudSnapshot(state, now));
        return;
      }

      hudAccumulator += dtSec;
      if (hudAccumulator >= 0.08) {
        hudAccumulator = 0;
        setHud(buildHudSnapshot(state, now));
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hud.phase, syncSharedVisualRefs]);

  // Keyboard support + focus-loss release hygiene
  useEffect(() => {
    const codeToPointerId = (code: string): number => {
      let hash = 0;
      for (let i = 0; i < code.length; i++) {
        hash = (hash * 31 + code.charCodeAt(i)) | 0;
      }
      return KEY_POINTER_BASE - Math.abs(hash % 500);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const state = matchRef.current;

      if (e.code === 'KeyM') {
        handleToggleMute();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (state.phase === 'playing') {
          e.preventDefault();
          handlePause();
        } else if (state.phase === 'paused') {
          e.preventDefault();
          handleResume();
        }
        return;
      }

      if (state.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStartMatch();
        return;
      }

      if (state.phase === 'playing' || state.phase === 'countdown') {
        if (TOP_KEYS.has(e.code)) {
          e.preventDefault();
          processDown('top', codeToPointerId(e.code), 0.35, 0.22);
        } else if (BOTTOM_KEYS.has(e.code)) {
          e.preventDefault();
          processDown('bottom', codeToPointerId(e.code), 0.65, 0.78);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (TOP_KEYS.has(e.code)) {
        processUp('top', codeToPointerId(e.code));
      } else if (BOTTOM_KEYS.has(e.code)) {
        processUp('bottom', codeToPointerId(e.code));
      }
    };

    const onBlurOrHidden = () => {
      clearAllPointers(matchRef.current, performance.now());
      syncHudImmediate();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlurOrHidden);
    document.addEventListener('visibilitychange', onBlurOrHidden);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlurOrHidden);
      document.removeEventListener('visibilitychange', onBlurOrHidden);
    };
  }, [
    handlePause,
    handleResume,
    handleStartMatch,
    handleToggleMute,
    processDown,
    processUp,
    syncHudImmediate,
  ]);

  const topLeadText =
    hud.lead.leader === 'top'
      ? `領先 +${hud.lead.leadMarginPct}%`
      : hud.lead.leader === 'bottom'
        ? `落後 -${hud.lead.leadMarginPct}%`
        : '平手 0%';

  const bottomLeadText =
    hud.lead.leader === 'bottom'
      ? `領先 +${hud.lead.leadMarginPct}%`
      : hud.lead.leader === 'top'
        ? `落後 -${hud.lead.leadMarginPct}%`
        : '平手 0%';

  const winnerForPads = hud.phase === 'gameover' ? (hud.result?.winner ?? null) : null;

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden flex flex-col bg-[#16121e]">
      {/* Transparent Event-Driven 60 FPS Pixel VFX Overlay */}
      <ArenaCanvas sharedRef={canvasSharedRef} />

      {/* Top Kid-Safe Non-Clickable Edge Guard (protects system notification/gesture bar) */}
      <div className="edge-guard-frame edge-guard-top" aria-hidden="true">
        <span
          className={`text-[10px] tracking-widest text-[#d4c8e8]/75 font-pixel ${
            faceToFace ? 'rotate-180' : ''
          }`}
        >
          ▲ 安全護框 · 手指請放紅框內 ▲
        </span>
      </div>

      {/* TOP PLAYER PAD ZONE (Red / Left Team) */}
      <div className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center bg-[#3b1521]">
        <PlayerPad
          player="top"
          rotated={faceToFace}
          isPressed={hud.topPressed}
          isBlockedFlash={hud.topBlockedFlash}
          cpm={hud.topCpm}
          leadText={topLeadText}
          isLeading={hud.lead.leader === 'top'}
          isLosingHard={hud.displayPosition < -18}
          validTaps={hud.topTaps}
          blockedTaps={hud.topBlocked}
          territoryPct={hud.lead.topTerritoryPct}
          isPlaying={hud.phase === 'playing'}
          isCountdown={hud.phase === 'countdown'}
          preStartSec={hud.preStartSec}
          winner={winnerForPads}
          onPadPointerDown={onPadPointerDown}
          onPadPointerUp={onPadPointerUp}
        />
      </div>

      {/* MIDDLE MAIN STAGE: Pixel Scoreboard Bar + 16-bit Tug-of-War Field */}
      <section className="relative z-10 w-full shrink-0 flex flex-col border-y-[3px] border-[#16121e] bg-[#16121e]">
        <CenterHud
          remainingSec={hud.remainingSec}
          lead={hud.lead}
          sessionScore={hud.sessionScore}
          muted={muted}
          isPlaying={hud.phase === 'playing'}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
        />
        <div
          className="w-full"
          style={{
            height: faceToFace
              ? 'clamp(150px, min(40dvh, 56vw, calc(100dvh - 340px)), 460px)'
              : 'clamp(190px, min(48dvh, 62vw, calc(100dvh - 300px)), 560px)',
          }}
        >
          <StageCanvas sharedRef={stageSharedRef} />
        </div>
      </section>

      {/* BOTTOM PLAYER PAD ZONE (Blue / Right Team) */}
      <div className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center bg-[#122447]">
        <PlayerPad
          player="bottom"
          rotated={false}
          isPressed={hud.bottomPressed}
          isBlockedFlash={hud.bottomBlockedFlash}
          cpm={hud.bottomCpm}
          leadText={bottomLeadText}
          isLeading={hud.lead.leader === 'bottom'}
          isLosingHard={hud.displayPosition > 18}
          validTaps={hud.bottomTaps}
          blockedTaps={hud.bottomBlocked}
          territoryPct={hud.lead.bottomTerritoryPct}
          isPlaying={hud.phase === 'playing'}
          isCountdown={hud.phase === 'countdown'}
          preStartSec={hud.preStartSec}
          winner={winnerForPads}
          onPadPointerDown={onPadPointerDown}
          onPadPointerUp={onPadPointerUp}
        />
      </div>

      {/* Bottom Kid-Safe Non-Clickable Edge Guard (protects Home / Back gestures) */}
      <div className="edge-guard-frame edge-guard-bottom" aria-hidden="true">
        <span className="text-[10px] tracking-widest text-[#d4c8e8]/75 font-pixel">
          ▼ 安全護框 · 手指請放藍框內 ▼
        </span>
      </div>

      {/* Non-blocking energetic GO! flash on starter pistol BANG */}
      {goFlashKey > 0 && hud.phase === 'playing' && (
        <div
          key={goFlashKey}
          className="fixed inset-0 z-30 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <div className="animate-go-burst font-pixel text-5xl sm:text-7xl font-bold tracking-wider text-[#ffe14d] drop-shadow-[4px_4px_0_#16121e]">
            開拉！！
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {hud.phase === 'title' && (
        <TitleOverlay
          settings={hud.settings}
          sessionScore={hud.sessionScore}
          faceToFace={faceToFace}
          muted={muted}
          fullscreenSupported={fullscreenSupported}
          isFullscreen={isFullscreen}
          onChangeDuration={handleChangeDuration}
          onToggleKo={handleToggleKo}
          onToggleFaceToFace={handleToggleFaceToFace}
          onToggleMute={handleToggleMute}
          onToggleFullscreen={handleToggleFullscreen}
          onResetSession={handleResetSession}
          onStart={handleStartMatch}
        />
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <PauseModal
          remainingSec={hud.remainingSec}
          fullscreenSupported={fullscreenSupported}
          isFullscreen={isFullscreen}
          onResume={handleResume}
          onRestart={handleStartMatch}
          onToggleFullscreen={handleToggleFullscreen}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {/* Post-Match Analytics & Winner Modal (shown after 1.6s finale animation) */}
      {hud.phase === 'gameover' && hud.result && resultsVisible && (
        <ResultsModal
          result={hud.result}
          sessionScore={hud.sessionScore}
          onPlayAgain={handleStartMatch}
          onBackToTitle={handleBackToTitle}
        />
      )}
    </main>
  );
}
