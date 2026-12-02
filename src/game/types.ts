export type PlayerId = 'top' | 'bottom';

export type GamePhase = 'title' | 'countdown' | 'playing' | 'paused' | 'gameover';

export type WinReason = 'ko' | 'timeout' | 'draw';

export interface MatchSettings {
  durationSec: number;
  koEnabled: boolean;
}

export interface PlayerRuntimeState {
  id: PlayerId;
  activePointers: Set<number>;
  isPressed: boolean;
  validTaps: number;
  blockedTaps: number;
  tapTimestampsMs: number[];
  currentCpm: number;
  peakCpm: number;
  lastPressAtMs: number;
  lastReleaseAtMs: number;
  lastBlockedAtMs: number;
}

export interface TempoSample {
  sec: number;
  topCpm: number;
  bottomCpm: number;
  position: number;
}

export interface PlayerSummary {
  id: PlayerId;
  validTaps: number;
  blockedTaps: number;
  avgCpm: number;
  peakCpm: number;
  finalTerritoryPct: number;
}

export interface MatchResult {
  winner: PlayerId | 'draw';
  reason: WinReason;
  elapsedSec: number;
  durationSec: number;
  leadMarginPct: number;
  top: PlayerSummary;
  bottom: PlayerSummary;
  tempoHistory: TempoSample[];
}

export interface MatchState {
  phase: GamePhase;
  settings: MatchSettings;
  preStartRemainingMs: number;
  elapsedMs: number;
  remainingMs: number;
  /**
   * Net push balance in [-100, +100].
   * +100 = top (red) full push / KO.
   * -100 = bottom (blue) full push / KO.
   *    0 = dead even (50% / 50%).
   */
  targetPosition: number;
  /** Smoothed position in [-100, +100] for fluid visual rendering */
  displayPosition: number;
  players: Record<PlayerId, PlayerRuntimeState>;
  tempoHistory: TempoSample[];
  lastSampleSec: number;
  result: MatchResult | null;
  sessionScore: {
    top: number;
    bottom: number;
    draws: number;
  };
}

export interface PointerDownEventResult {
  outcome: 'pressed' | 'blocked' | 'ignored';
  player: PlayerId;
  currentCpm: number;
  triggeredKo: boolean;
  leaderChanged: boolean;
}

export interface PointerUpEventResult {
  outcome: 'released' | 'still_held' | 'ignored';
  player: PlayerId;
  remainingPointers: number;
}

export interface LeadStats {
  leader: PlayerId | 'draw';
  topTerritoryPct: number;
  bottomTerritoryPct: number;
  /** Exact territory gap |topTerritoryPct - bottomTerritoryPct|, 0..100 */
  leadMarginPct: number;
  /** Normalized pointer offset -1..+1 (+1 = top leads, -1 = bottom leads) */
  normalizedBalance: number;
}
