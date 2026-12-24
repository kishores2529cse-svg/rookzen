import { describe, expect, it } from 'vitest';
import {
  aggregateSideAccuracy,
  classifyMove,
  computeMoveAccuracy,
  cpToWinPercent,
  estimateGameRating,
} from '../analysis.js';

describe('Match analysis & accuracy math', () => {
  it('converts equal centipawns to 50% win probability and respects monotonicity', () => {
    expect(cpToWinPercent(0)).toBeCloseTo(50, 2);
    expect(cpToWinPercent(300)).toBeGreaterThan(70);
    expect(cpToWinPercent(-300)).toBeLessThan(30);
  });

  it('computes high accuracy for 0 win loss and low accuracy for large blunders', () => {
    expect(computeMoveAccuracy(0)).toBe(100);
    expect(computeMoveAccuracy(2)).toBeGreaterThan(90);
    expect(computeMoveAccuracy(35)).toBeLessThan(25);
  });

  it('classifies best, mistake, miss, and blunder moves accurately', () => {
    expect(
      classifyMove({
        playedUci: 'e2e4',
        bestMoveUci: 'e2e4',
        winBeforeForMover: 52,
        winAfterForMover: 53,
      }),
    ).toBe('best');

    expect(
      classifyMove({
        playedUci: 'a2a3',
        bestMoveUci: 'd2d4',
        winBeforeForMover: 55,
        winAfterForMover: 44,
      }),
    ).toBe('mistake');

    expect(
      classifyMove({
        playedUci: 'g1f3',
        bestMoveUci: 'd1h5',
        winBeforeForMover: 82,
        winAfterForMover: 52,
      }),
    ).toBe('miss');

    expect(
      classifyMove({
        playedUci: 'd1h5',
        bestMoveUci: 'g1f3',
        winBeforeForMover: 55,
        winAfterForMover: 15,
      }),
    ).toBe('blunder');
  });

  it('aggregates side accuracy and estimates game rating', () => {
    const acc = aggregateSideAccuracy([98, 95, 90, 40]);
    expect(acc).toBeGreaterThan(70);
    expect(acc).toBeLessThan(90);

    const high = estimateGameRating({ accuracy: 88, opponentRating: 1250, playerResultScore: 1 });
    const low = estimateGameRating({ accuracy: 48, opponentRating: 1250, playerResultScore: 0 });
    expect(high).toBeGreaterThan(1500);
    expect(low).toBeLessThan(1100);
  });
});
