import { describe, expect, it } from 'vitest';
import { calculateGlicko2, updatePairRatings } from '../glicko2.js';
import { RATING_DEFAULTS } from '../constants.js';

describe('Glicko-2 rating system', () => {
  it('matches Mark Glickman’s official worked example closely', () => {
    const updated = calculateGlicko2(
      { rating: 1500, rd: 200, volatility: 0.06, games: 10 },
      [
        { rating: 1400, rd: 30, score: 1 },
        { rating: 1550, rd: 100, score: 0 },
        { rating: 1700, rd: 300, score: 0 },
      ],
    );
    // Paper result: rating ~1464.06, RD ~151.52, vol ~0.05999
    expect(updated.rating).toBeGreaterThanOrEqual(1463);
    expect(updated.rating).toBeLessThanOrEqual(1465);
    expect(updated.rd).toBeGreaterThan(150);
    expect(updated.rd).toBeLessThan(153);
    expect(updated.volatility).toBeCloseTo(0.05999, 3);
    expect(updated.games).toBe(13);
  });

  it('updates both players cleanly after a decisive head-to-head game', () => {
    const pair = updatePairRatings(RATING_DEFAULTS, RATING_DEFAULTS, '1-0');
    expect(pair.whiteDelta).toBeGreaterThan(0);
    expect(pair.blackDelta).toBeLessThan(0);
    expect(pair.whiteDelta).toBe(-pair.blackDelta);
    expect(pair.white.rd).toBeLessThan(RATING_DEFAULTS.rd);
    expect(pair.white.games).toBe(1);
    expect(pair.black.games).toBe(1);
  });

  it('moves ratings toward each other after a draw between unequal players', () => {
    const strong = { rating: 1800, rd: 80, volatility: 0.06, games: 40 };
    const weak = { rating: 1400, rd: 120, volatility: 0.06, games: 15 };
    const pair = updatePairRatings(strong, weak, '1/2-1/2');
    expect(pair.whiteDelta).toBeLessThan(0);
    expect(pair.blackDelta).toBeGreaterThan(0);
  });
});
