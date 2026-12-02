import type {
  LeadStats,
  MatchResult,
  MatchSettings,
  MatchState,
  PlayerId,
  PlayerRuntimeState,
  PointerDownEventResult,
  PointerUpEventResult,
} from './types';

export const CPM_WINDOW_MS = 1500;
export const PUSH_PER_TAP = 4.0;
export const KO_THRESHOLD = 100;
export const TEMPO_SAMPLE_INTERVAL_SEC = 0.5;
export const PRE_START_COUNTDOWN_MS = 2000;

export function createPlayerState(id: PlayerId): PlayerRuntimeState {
  return {
    id,
    activePointers: new Set<number>(),
    isPressed: false,
    validTaps: 0,
    blockedTaps: 0,
    tapTimestampsMs: [],
    currentCpm: 0,
    peakCpm: 0,
    lastPressAtMs: -1,
    lastReleaseAtMs: -1,
    lastBlockedAtMs: -1,
  };
}

export function createMatchState(
  settings: MatchSettings = { durationSec: 30, koEnabled: true },
  sessionScore: { top: number; bottom: number; draws: number } = {
    top: 0,
    bottom: 0,
    draws: 0,
  },
): MatchState {
  const durationMs = Math.max(1, settings.durationSec) * 1000;
  return {
    phase: 'title',
    settings: { ...settings },
    preStartRemainingMs: 0,
    elapsedMs: 0,
    remainingMs: durationMs,
    targetPosition: 0,
    displayPosition: 0,
    players: {
      top: createPlayerState('top'),
      bottom: createPlayerState('bottom'),
    },
    tempoHistory: [{ sec: 0, topCpm: 0, bottomCpm: 0, position: 0 }],
    lastSampleSec: 0,
    result: null,
    sessionScore: { ...sessionScore },
  };
}

export function startNewMatch(
  prev: MatchState,
  overrideSettings?: Partial<MatchSettings>,
  withCountdown = false,
): MatchState {
  const nextSettings: MatchSettings = {
    durationSec: overrideSettings?.durationSec ?? prev.settings.durationSec,
    koEnabled: overrideSettings?.koEnabled ?? prev.settings.koEnabled,
  };
  const next = createMatchState(nextSettings, prev.sessionScore);
  if (withCountdown) {
    next.phase = 'countdown';
    next.preStartRemainingMs = PRE_START_COUNTDOWN_MS;
  } else {
    next.phase = 'playing';
    next.preStartRemainingMs = 0;
  }
  return next;
}

export function computeRollingCpm(
  timestampsMs: number[],
  nowMs: number,
  elapsedActiveMs?: number,
): number {
  const cutoff = nowMs - CPM_WINDOW_MS;
  let count = 0;
  for (let i = timestampsMs.length - 1; i >= 0; i--) {
    if (timestampsMs[i] >= cutoff) {
      count++;
    } else {
      break;
    }
  }
  if (count === 0) return 0;

  const effectiveWindowMs =
    elapsedActiveMs !== undefined && elapsedActiveMs > 0
      ? Math.min(CPM_WINDOW_MS, Math.max(500, elapsedActiveMs))
      : CPM_WINDOW_MS;

  return Math.round((count / (effectiveWindowMs / 1000)) * 60);
}

export function pruneOldTimestamps(timestampsMs: number[], nowMs: number): void {
  const cutoff = nowMs - CPM_WINDOW_MS - 250;
  let removeCount = 0;
  while (removeCount < timestampsMs.length && timestampsMs[removeCount] < cutoff) {
    removeCount++;
  }
  if (removeCount > 0) {
    timestampsMs.splice(0, removeCount);
  }
}

export function computeLeadStats(position: number): LeadStats {
  const clamped = Math.max(-100, Math.min(100, position));
  const topTerritoryPct = Math.round(50 + clamped / 2);
  const bottomTerritoryPct = 100 - topTerritoryPct;
  const leadMarginPct = Math.abs(topTerritoryPct - bottomTerritoryPct);

  let leader: PlayerId | 'draw' = 'draw';
  if (topTerritoryPct > bottomTerritoryPct) {
    leader = 'top';
  } else if (bottomTerritoryPct > topTerritoryPct) {
    leader = 'bottom';
  }

  return {
    leader,
    topTerritoryPct,
    bottomTerritoryPct,
    leadMarginPct,
    normalizedBalance: clamped / 100,
  };
}

/**
 * Handles a touch/pointer/key press on a player's half.
 * Enforces the iPad single-button lock rule:
 * - Each side acts as ONE physical button.
 * - If any finger is still holding down that side, any additional finger press
 *   on the same side is INVALID (blocked) and does NOT count as a tap.
 * - Both sides are completely independent for simultaneous multi-touch.
 */
export function handlePointerDown(
  state: MatchState,
  playerId: PlayerId,
  pointerId: number,
  nowMs: number,
): PointerDownEventResult {
  const player = state.players[playerId];
  if (state.phase === 'countdown') {
    player.lastBlockedAtMs = nowMs;
    return {
      outcome: 'blocked',
      player: playerId,
      currentCpm: 0,
      triggeredKo: false,
      leaderChanged: false,
    };
  }
  if (player.activePointers.has(pointerId)) {
    return {
      outcome: 'ignored',
      player: playerId,
      currentCpm: player.currentCpm,
      triggeredKo: false,
      leaderChanged: false,
    };
  }

  const wasAlreadyPressed = player.activePointers.size > 0;
  player.activePointers.add(pointerId);
  player.isPressed = true;

  if (wasAlreadyPressed) {
    if (state.phase === 'playing') {
      player.blockedTaps += 1;
    }
    player.lastBlockedAtMs = nowMs;
    return {
      outcome: 'blocked',
      player: playerId,
      currentCpm: player.currentCpm,
      triggeredKo: false,
      leaderChanged: false,
    };
  }

  // Valid press from released state
  player.lastPressAtMs = nowMs;
  player.tapTimestampsMs.push(nowMs);
  pruneOldTimestamps(player.tapTimestampsMs, nowMs);

  const prevLeader = computeLeadStats(state.targetPosition).leader;
  let triggeredKo = false;

  if (state.phase === 'playing') {
    player.validTaps += 1;
    const delta = playerId === 'top' ? PUSH_PER_TAP : -PUSH_PER_TAP;
    state.targetPosition = Math.max(
      -KO_THRESHOLD,
      Math.min(KO_THRESHOLD, state.targetPosition + delta),
    );
    player.currentCpm = computeRollingCpm(
      player.tapTimestampsMs,
      nowMs,
      state.elapsedMs,
    );
    if (player.currentCpm > player.peakCpm) {
      player.peakCpm = player.currentCpm;
    }

    if (
      state.settings.koEnabled &&
      Math.abs(state.targetPosition) >= KO_THRESHOLD
    ) {
      state.displayPosition = state.targetPosition;
      finalizeMatch(state, 'ko');
      triggeredKo = true;
    }
  } else {
    // Allow tactile test taps on title screen without altering match stats
    player.currentCpm = computeRollingCpm(player.tapTimestampsMs, nowMs);
  }

  const nextLeader = computeLeadStats(state.targetPosition).leader;
  const leaderChanged =
    state.phase === 'playing' &&
    nextLeader !== 'draw' &&
    prevLeader !== nextLeader;

  return {
    outcome: 'pressed',
    player: playerId,
    currentCpm: player.currentCpm,
    triggeredKo,
    leaderChanged,
  };
}

/**
 * Handles a touch/pointer/key release on a player's half.
 * Only transitions the side back to RELEASED when ALL active pointers
 * on that side have been lifted.
 */
export function handlePointerUp(
  state: MatchState,
  playerId: PlayerId,
  pointerId: number,
  nowMs: number,
): PointerUpEventResult {
  const player = state.players[playerId];
  if (!player.activePointers.has(pointerId)) {
    return {
      outcome: 'ignored',
      player: playerId,
      remainingPointers: player.activePointers.size,
    };
  }

  player.activePointers.delete(pointerId);
  if (player.activePointers.size === 0) {
    player.isPressed = false;
    player.lastReleaseAtMs = nowMs;
    return {
      outcome: 'released',
      player: playerId,
      remainingPointers: 0,
    };
  }

  return {
    outcome: 'still_held',
    player: playerId,
    remainingPointers: player.activePointers.size,
  };
}

export function clearAllPointers(state: MatchState, nowMs: number): void {
  for (const id of ['top', 'bottom'] as const) {
    const p = state.players[id];
    if (p.activePointers.size > 0 || p.isPressed) {
      p.activePointers.clear();
      p.isPressed = false;
      p.lastReleaseAtMs = nowMs;
    }
  }
}

export interface StepResult {
  finishedByTimeout: boolean;
  countdownTickSec: number | null;
  preStartBeepStep: 1 | null;
  startedFromCountdown: boolean;
}

/**
 * Advances simulation by clamped dtSec (<= 0.05s).
 */
export function stepMatch(
  state: MatchState,
  rawDtSec: number,
  nowMs: number,
): StepResult {
  const dtSec = Math.max(0, Math.min(rawDtSec, 0.05));

  if (state.phase === 'countdown') {
    const prevPreMs = state.preStartRemainingMs;
    state.preStartRemainingMs = Math.max(0, state.preStartRemainingMs - dtSec * 1000);
    if (state.preStartRemainingMs <= 0) {
      state.phase = 'playing';
      clearAllPointers(state, nowMs);
      return {
        finishedByTimeout: false,
        countdownTickSec: null,
        preStartBeepStep: null,
        startedFromCountdown: true,
      };
    }
    const preStartBeepStep: 1 | null =
      prevPreMs > 1000 && state.preStartRemainingMs <= 1000 ? 1 : null;
    return {
      finishedByTimeout: false,
      countdownTickSec: null,
      preStartBeepStep,
      startedFromCountdown: false,
    };
  }

  // Keep rolling CPM fresh even on title test pads
  for (const id of ['top', 'bottom'] as const) {
    const p = state.players[id];
    pruneOldTimestamps(p.tapTimestampsMs, nowMs);
    p.currentCpm = computeRollingCpm(
      p.tapTimestampsMs,
      nowMs,
      state.phase === 'playing' ? state.elapsedMs : undefined,
    );
    if (state.phase === 'playing' && p.currentCpm > p.peakCpm) {
      p.peakCpm = p.currentCpm;
    }
  }

  if (state.phase !== 'playing') {
    return {
      finishedByTimeout: false,
      countdownTickSec: null,
      preStartBeepStep: null,
      startedFromCountdown: false,
    };
  }

  const prevWholeSec = Math.ceil(state.remainingMs / 1000);
  const dtMs = dtSec * 1000;
  state.elapsedMs += dtMs;
  state.remainingMs = Math.max(0, state.settings.durationSec * 1000 - state.elapsedMs);

  // Smooth spring interpolation for display position
  const alpha = 1 - Math.exp(-16 * dtSec);
  state.displayPosition += (state.targetPosition - state.displayPosition) * alpha;
  if (Math.abs(state.targetPosition - state.displayPosition) < 0.05) {
    state.displayPosition = state.targetPosition;
  }

  // Record tempo samples every 0.5s for the post-match sparkline
  const elapsedSec = state.elapsedMs / 1000;
  if (elapsedSec - state.lastSampleSec >= TEMPO_SAMPLE_INTERVAL_SEC) {
    state.lastSampleSec = elapsedSec;
    state.tempoHistory.push({
      sec: Number(elapsedSec.toFixed(1)),
      topCpm: state.players.top.currentCpm,
      bottomCpm: state.players.bottom.currentCpm,
      position: Number(state.targetPosition.toFixed(1)),
    });
  }

  const nextWholeSec = Math.ceil(state.remainingMs / 1000);
  let countdownTickSec: number | null = null;
  if (nextWholeSec < prevWholeSec && nextWholeSec <= 10 && nextWholeSec >= 1) {
    countdownTickSec = nextWholeSec;
  }

  if (state.remainingMs <= 0) {
    state.displayPosition = state.targetPosition;
    finalizeMatch(state, 'timeout');
    return {
      finishedByTimeout: true,
      countdownTickSec: null,
      preStartBeepStep: null,
      startedFromCountdown: false,
    };
  }

  return {
    finishedByTimeout: false,
    countdownTickSec,
    preStartBeepStep: null,
    startedFromCountdown: false,
  };
}

export function finalizeMatch(
  state: MatchState,
  trigger: 'ko' | 'timeout',
): MatchResult {
  const lead = computeLeadStats(state.targetPosition);
  const elapsedSec = Math.max(0.1, state.elapsedMs / 1000);

  const buildSummary = (id: PlayerId) => {
    const p = state.players[id];
    const avgCpm = Math.round((p.validTaps / elapsedSec) * 60);
    const peakCpm = Math.max(Math.round(p.peakCpm), p.validTaps > 0 ? avgCpm : 0);
    return {
      id,
      validTaps: p.validTaps,
      blockedTaps: p.blockedTaps,
      avgCpm,
      peakCpm,
      finalTerritoryPct:
        id === 'top' ? lead.topTerritoryPct : lead.bottomTerritoryPct,
    };
  };

  const topSummary = buildSummary('top');
  const bottomSummary = buildSummary('bottom');

  let winner: PlayerId | 'draw' = lead.leader;
  let reason: MatchResult['reason'] = trigger;

  if (winner === 'draw') {
    // Tie-breaker: if position is 0, check validTaps (usually equal too)
    if (topSummary.validTaps > bottomSummary.validTaps) {
      winner = 'top';
    } else if (bottomSummary.validTaps > topSummary.validTaps) {
      winner = 'bottom';
    } else {
      reason = 'draw';
    }
  }

  // Push final tempo point
  const finalSec = Number(elapsedSec.toFixed(1));
  const lastPoint = state.tempoHistory[state.tempoHistory.length - 1];
  if (!lastPoint || finalSec > lastPoint.sec) {
    state.tempoHistory.push({
      sec: finalSec,
      topCpm: state.players.top.currentCpm,
      bottomCpm: state.players.bottom.currentCpm,
      position: Number(state.targetPosition.toFixed(1)),
    });
  }

  if (winner === 'top') {
    state.sessionScore.top += 1;
  } else if (winner === 'bottom') {
    state.sessionScore.bottom += 1;
  } else {
    state.sessionScore.draws += 1;
  }

  const result: MatchResult = {
    winner,
    reason,
    elapsedSec: Number(elapsedSec.toFixed(1)),
    durationSec: state.settings.durationSec,
    leadMarginPct: lead.leadMarginPct,
    top: topSummary,
    bottom: bottomSummary,
    tempoHistory: [...state.tempoHistory],
  };

  state.result = result;
  state.phase = 'gameover';
  return result;
}
