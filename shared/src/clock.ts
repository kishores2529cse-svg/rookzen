import type { Color, GameStatus } from './types.js';

export interface ClockState {
  whiteTimeMs: number;
  blackTimeMs: number;
  turn: Color;
  turnStartedAtMs: number | null;
  incrementMs: number;
  plyCount: number;
  status: GameStatus;
}

export interface EffectiveClocks {
  whiteTimeMs: number;
  blackTimeMs: number;
  flagged: Color | null;
  elapsedMs: number;
}

/**
 * Pure calculation of remaining clock time at `nowMs`.
 * Clocks only start ticking once the game is active AND at least one move (White's first move)
 * has been played (`plyCount >= 1`), matching standard Lichess / chess.com behavior.
 */
export function computeEffectiveClocks(state: ClockState, nowMs: number): EffectiveClocks {
  if (
    state.status !== 'active' ||
    state.turnStartedAtMs === null ||
    state.plyCount < 1
  ) {
    return {
      whiteTimeMs: Math.max(0, state.whiteTimeMs),
      blackTimeMs: Math.max(0, state.blackTimeMs),
      flagged: null,
      elapsedMs: 0,
    };
  }

  const elapsedMs = Math.max(0, nowMs - state.turnStartedAtMs);
  const whiteTimeMs = state.turn === 'w'
    ? Math.max(0, state.whiteTimeMs - elapsedMs)
    : Math.max(0, state.whiteTimeMs);
  const blackTimeMs = state.turn === 'b'
    ? Math.max(0, state.blackTimeMs - elapsedMs)
    : Math.max(0, state.blackTimeMs);

  let flagged: Color | null = null;
  if (state.turn === 'w' && state.whiteTimeMs - elapsedMs <= 0) {
    flagged = 'w';
  } else if (state.turn === 'b' && state.blackTimeMs - elapsedMs <= 0) {
    flagged = 'b';
  }

  return { whiteTimeMs, blackTimeMs, flagged, elapsedMs };
}

export interface MoveClockResult {
  whiteTimeMs: number;
  blackTimeMs: number;
  timeLeftForMoverMs: number;
  flagged: boolean;
  nextTurnStartedAtMs: number;
}

/**
 * Computes updated clock state after the player on `state.turn` submits a legal move at `nowMs`.
 * - For White's very first move (plyCount === 0), no time is deducted and no increment added;
 *   the clock simply starts for Black at `nowMs`.
 * - For Black's first move (plyCount === 1) and all subsequent moves, elapsed time is subtracted;
 *   if the mover still has > 0ms left, increment is added.
 */
export function applyMoveToClock(state: ClockState, nowMs: number): MoveClockResult {
  if (state.plyCount === 0 || state.turnStartedAtMs === null) {
    const timeLeftForMoverMs = state.turn === 'w' ? state.whiteTimeMs : state.blackTimeMs;
    return {
      whiteTimeMs: Math.max(0, state.whiteTimeMs),
      blackTimeMs: Math.max(0, state.blackTimeMs),
      timeLeftForMoverMs: Math.max(0, timeLeftForMoverMs),
      flagged: false,
      nextTurnStartedAtMs: nowMs,
    };
  }

  const elapsedMs = Math.max(0, nowMs - state.turnStartedAtMs);
  const moverTimeBefore = state.turn === 'w' ? state.whiteTimeMs : state.blackTimeMs;
  const remainingAfterElapsed = moverTimeBefore - elapsedMs;

  if (remainingAfterElapsed <= 0) {
    return {
      whiteTimeMs: state.turn === 'w' ? 0 : Math.max(0, state.whiteTimeMs),
      blackTimeMs: state.turn === 'b' ? 0 : Math.max(0, state.blackTimeMs),
      timeLeftForMoverMs: 0,
      flagged: true,
      nextTurnStartedAtMs: nowMs,
    };
  }

  const updatedMoverTime = remainingAfterElapsed + state.incrementMs;
  return {
    whiteTimeMs: state.turn === 'w' ? updatedMoverTime : Math.max(0, state.whiteTimeMs),
    blackTimeMs: state.turn === 'b' ? updatedMoverTime : Math.max(0, state.blackTimeMs),
    timeLeftForMoverMs: updatedMoverTime,
    flagged: false,
    nextTurnStartedAtMs: nowMs,
  };
}

/**
 * Formats milliseconds into `M:SS`, or `M:SS.d` when below 10 seconds.
 */
export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 10_000) {
    const totalTenths = Math.floor(clamped / 100);
    const seconds = Math.floor(totalTenths / 10);
    const tenths = totalTenths % 10;
    return `0:${String(seconds).padStart(2, '0')}.${tenths}`;
  }
  const totalSeconds = Math.ceil(clamped / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
