import type { Color } from './types.js';

export type MoveClassification =
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface ClassificationCounts {
  great: number;
  best: number;
  excellent: number;
  good: number;
  mistake: number;
  miss: number;
  blunder: number;
}

export interface AnalyzedPly {
  ply: number;
  san: string;
  uci: string;
  color: Color;
  /** Centipawns from White's perspective after this move (clamped +-1200 for chart) */
  evalCpWhite: number;
  /** Mate in N from White's perspective if applicable (+ means White mates, - means Black mates) */
  mateWhite: number | null;
  /** Win probability [0..100] from White's perspective after this move */
  winWhite: number;
  /** Move accuracy [0..100] */
  accuracy: number;
  classification: MoveClassification;
  bestMoveUci: string | null;
}

export interface SideAnalysisSummary {
  accuracy: number;
  gameRating: number;
  counts: ClassificationCounts;
}

export interface MatchAnalysisResult {
  totalPlies: number;
  analyzedPlies: number;
  complete: boolean;
  plies: AnalyzedPly[];
  white: SideAnalysisSummary;
  black: SideAnalysisSummary;
}

export function emptyCounts(): ClassificationCounts {
  return {
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

/**
 * Converts centipawn score (from White's perspective) into White's win probability [0..100]
 * using the standard Lichess sigmoid curve.
 */
export function cpToWinPercent(cpWhite: number): number {
  const clamped = Math.max(-1500, Math.min(1500, cpWhite));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

export function evalToWinPercent(cpWhite: number, mateWhite: number | null): number {
  if (mateWhite !== null) {
    return mateWhite > 0 ? 100 : 0;
  }
  return cpToWinPercent(cpWhite);
}

/**
 * Lichess move accuracy formula based on win% lost on the move.
 */
export function computeMoveAccuracy(winLoss: number): number {
  const clampedLoss = Math.max(0, winLoss);
  const raw = 103.1668 * Math.exp(-0.04354 * clampedLoss) - 3.1669;
  return Math.max(0, Math.min(100, Math.round(raw * 10) / 10));
}

export function classifyMove(params: {
  playedUci: string;
  bestMoveUci: string | null;
  winBeforeForMover: number;
  winAfterForMover: number;
  mateFound?: boolean;
}): MoveClassification {
  const { playedUci, bestMoveUci, winBeforeForMover, winAfterForMover, mateFound } = params;
  const winLoss = Math.max(0, winBeforeForMover - winAfterForMover);
  const winGain = winAfterForMover - winBeforeForMover;
  const isEngineBest = Boolean(bestMoveUci && playedUci === bestMoveUci);

  if (mateFound || (isEngineBest && winGain >= 6 && winBeforeForMover < 65)) {
    return 'great';
  }
  if (isEngineBest || winLoss <= 0.8) {
    return 'best';
  }
  if (winLoss <= 3.5) {
    return 'excellent';
  }
  if (winLoss <= 7.5) {
    return 'good';
  }
  if (winLoss <= 16.0) {
    // If player had a decisive winning advantage (>= 72%) and dropped into equality without losing material outright
    if (winBeforeForMover >= 72 && winAfterForMover >= 45 && winAfterForMover <= 60) {
      return 'miss';
    }
    return 'mistake';
  }
  if (winBeforeForMover >= 75 && winAfterForMover >= 44) {
    return 'miss';
  }
  return 'blunder';
}

export function aggregateSideAccuracy(accuracies: number[]): number {
  if (accuracies.length === 0) return 0;
  const mean = accuracies.reduce((s, v) => s + v, 0) / accuracies.length;
  // Harmonic-like weighting penalizes blunders realistically without hitting 0 on a single mistake
  const safeHarmonic =
    accuracies.length /
    accuracies.reduce((s, v) => s + 1 / Math.max(12, v), 0);
  const blended = mean * 0.65 + safeHarmonic * 0.35;
  return Math.round(blended * 10) / 10;
}

export function estimateGameRating(params: {
  accuracy: number;
  opponentRating: number;
  playerResultScore: 0 | 0.5 | 1;
}): number {
  if (params.accuracy <= 0) return params.opponentRating;
  const accFactor = (params.accuracy - 62) * 14;
  const resultBonus = params.playerResultScore === 1 ? 120 : params.playerResultScore === 0 ? -120 : 0;
  const raw = params.opponentRating + accFactor + resultBonus;
  const clamped = Math.max(250, Math.min(2950, raw));
  return Math.round(clamped / 50) * 50;
}
