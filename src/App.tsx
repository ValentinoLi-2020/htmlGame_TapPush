import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArenaCanvas,
  type ArenaCanvasSharedState,
} from './components/ArenaCanvas';
import { CenterHud } from './components/CenterHud';
import { PauseModal } from './components/PauseModal';
import { PlayerPad } from './components/PlayerPad';
import { ResultsModal } from './components/ResultsModal';
import { TitleOverlay } from './components/TitleOverlay';
import {
  TugOfWarTrack,
  type TugTrackSharedState,
} from './components/TugOfWarTrack';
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

function buildHudSnapshot(state: MatchState, nowMs: number): HudSnapshot {
  const lead = computeLeadStats(state.displayPosition);
  return {
    phase: state.phase,
    settings: { ...state.settings },
    preStartSec: state.preStartRemainingMs / 1000,
    remainingSec: state.remainingMs / 1000,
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

  const tugTrackSharedRef = useRef<TugTrackSharedState>({
    displayPosition: 0,
    topPressed: false,
    bottomPressed: false,
    topCpm: 0,
    bottomCpm: 0,
    topBlockedAtMs: -1,
    bottomBlockedAtMs: -1,
    koEnabled: true,
    isPlaying: false,
    isCountdown: false,
    pendingPulls: [],
    requestDraw: () => {},
  });

  const [hud, setHud] = useState<HudSnapshot>(() =>
    buildHudSnapshot(matchRef.current, performance.now()),
  );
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

    tugTrackSharedRef.current.displayPosition = state.displayPosition;
    tugTrackSharedRef.current.topPressed = state.players.top.isPressed;
    tugTrackSharedRef.current.bottomPressed = state.players.bottom.isPressed;
    tugTrackSharedRef.current.topCpm = state.players.top.currentCpm;
    tugTrackSharedRef.current.bottomCpm = state.players.bottom.currentCpm;
    tugTrackSharedRef.current.topBlockedAtMs = state.players.top.lastBlockedAtMs;
    tugTrackSharedRef.current.bottomBlockedAtMs =
      state.players.bottom.lastBlockedAtMs;
    tugTrackSharedRef.current.koEnabled = state.settings.koEnabled;
    tugTrackSharedRef.current.isPlaying = state.phase === 'playing';
    tugTrackSharedRef.current.isCountdown = state.phase === 'countdown';
  }, []);

  const syncHudImmediate = useCallback(() => {
    const now = performance.now();
    const state = matchRef.current;
    syncSharedVisualRefs(state);
    canvasSharedRef.current.requestDraw();
    tugTrackSharedRef.current.requestDraw();
    setHud(buildHudSnapshot(state, now));
  }, [syncSharedVisualRefs]);

  // Mirror state machine phase to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = hud.phase;
  }, [hud.phase]);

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
    tugTrackSharedRef.current.pendingPulls.length = 0;
    document.body.dataset.state = 'countdown';
    // Play initial "各就各位" ready cue; actual referee whistle blows 2s later!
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
        tugTrackSharedRef.current.pendingPulls.push(player);
        if (res.leaderChanged) {
          soundEngine.playLeadFlip();
        }
        if (res.triggeredKo) {
          clearAllPointers(state, now);
          document.body.dataset.state = 'gameover';
          soundEngine.playVictory(true);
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

  // Run simulation loop strictly during pre-start countdown or active playing (0% idle CPU otherwise)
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
        soundEngine.playStartBurst();
        setGoFlashKey((k) => k + 1);
        canvasSharedRef.current.requestDraw();
        tugTrackSharedRef.current.requestDraw();
        setHud(buildHudSnapshot(state, now));
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (
        Math.abs(state.displayPosition - prevPos) > 0.01 ||
        canvasSharedRef.current.isUrgent
      ) {
        canvasSharedRef.current.requestDraw();
        tugTrackSharedRef.current.requestDraw();
      }

      if (stepRes.countdownTickSec !== null) {
        soundEngine.playCountdownTick(stepRes.countdownTickSec);
      }

      if (stepRes.finishedByTimeout) {
        clearAllPointers(state, now);
        document.body.dataset.state = 'gameover';
        soundEngine.playVictory(false);
        syncSharedVisualRefs(state);
        canvasSharedRef.current.requestDraw();
        tugTrackSharedRef.current.requestDraw();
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
          processDown('top', codeToPointerId(e.code), 0.5, 0.24);
        } else if (BOTTOM_KEYS.has(e.code)) {
          e.preventDefault();
          processDown('bottom', codeToPointerId(e.code), 0.5, 0.76);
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

  const showArenaControls = hud.phase !== 'title';

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden flex flex-row bg-[#0F1115]">
      {/* Event-Driven 60 FPS VFX & Sports Stadium Backdrop Canvas */}
      <ArenaCanvas sharedRef={canvasSharedRef} />

      {/* Active Gameplay Split Arena: Main Tap Column + Right Live Tug-of-War Track */}
      {showArenaControls && (
        <>
          <div className="relative z-10 flex-1 min-w-0 h-full flex flex-col justify-between">
            {/* TOP PLAYER HALF (Red / Rotated 180° for tabletop opponent) */}
            <div className="flex-1 min-h-0 w-full">
              <PlayerPad
                player="top"
                isPressed={hud.topPressed}
                isBlockedFlash={hud.topBlockedFlash}
                validTaps={hud.topTaps}
                blockedTaps={hud.topBlocked}
                territoryPct={hud.lead.topTerritoryPct}
                isPlaying={hud.phase === 'playing'}
                isCountdown={hud.phase === 'countdown'}
                preStartSec={hud.preStartSec}
                isTitleDemo={false}
                onPadPointerDown={onPadPointerDown}
                onPadPointerUp={onPadPointerUp}
              />
            </div>

            {/* LIGHTWEIGHT SEMI-TRANSPARENT CENTER TELEMETRY STRIP */}
            <CenterHud
              topCpm={hud.topCpm}
              bottomCpm={hud.bottomCpm}
              remainingSec={hud.remainingSec}
              lead={hud.lead}
              sessionScore={hud.sessionScore}
              muted={muted}
              isPlaying={hud.phase === 'playing'}
              onToggleMute={handleToggleMute}
              onPause={handlePause}
            />

            {/* BOTTOM PLAYER HALF (Blue / Upright) */}
            <div className="flex-1 min-h-0 w-full">
              <PlayerPad
                player="bottom"
                isPressed={hud.bottomPressed}
                isBlockedFlash={hud.bottomBlockedFlash}
                validTaps={hud.bottomTaps}
                blockedTaps={hud.bottomBlocked}
                territoryPct={hud.lead.bottomTerritoryPct}
                isPlaying={hud.phase === 'playing'}
                isCountdown={hud.phase === 'countdown'}
                preStartSec={hud.preStartSec}
                isTitleDemo={false}
                onPadPointerDown={onPadPointerDown}
                onPadPointerUp={onPadPointerUp}
              />
            </div>
          </div>

          {/* RIGHT-SIDE VERTICAL LIVE TUG-OF-WAR TRACK (Zero Center Occlusion) */}
          <TugOfWarTrack sharedRef={tugTrackSharedRef} />
        </>
      )}

      {/* Non-blocking energetic GO! flash on referee starting whistle */}
      {goFlashKey > 0 && hud.phase === 'playing' && (
        <div
          key={goFlashKey}
          className="fixed inset-0 z-30 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <div className="animate-go-burst font-display text-6xl sm:text-7xl font-extrabold tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]">
            開戰！
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {hud.phase === 'title' && (
        <TitleOverlay
          settings={hud.settings}
          sessionScore={hud.sessionScore}
          muted={muted}
          fullscreenSupported={fullscreenSupported}
          isFullscreen={isFullscreen}
          onChangeDuration={handleChangeDuration}
          onToggleKo={handleToggleKo}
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

      {/* Post-Match Analytics & Winner Modal */}
      {hud.phase === 'gameover' && hud.result && (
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
