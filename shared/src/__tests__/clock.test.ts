import { describe, expect, it } from 'vitest';
import { applyMoveToClock, computeEffectiveClocks, formatClock } from '../clock.js';

describe('Clock math', () => {
  it('does not tick on ply 0 before White plays', () => {
    const effective = computeEffectiveClocks(
      {
        whiteTimeMs: 180_000,
        blackTimeMs: 180_000,
        turn: 'w',
        turnStartedAtMs: 1_000,
        incrementMs: 2_000,
        plyCount: 0,
        status: 'active',
      },
      25_000,
    );
    expect(effective.whiteTimeMs).toBe(180_000);
    expect(effective.blackTimeMs).toBe(180_000);
    expect(effective.flagged).toBeNull();
  });

  it('starts the clock cleanly after White’s first move without increment', () => {
    const result = applyMoveToClock(
      {
        whiteTimeMs: 180_000,
        blackTimeMs: 180_000,
        turn: 'w',
        turnStartedAtMs: null,
        incrementMs: 2_000,
        plyCount: 0,
        status: 'active',
      },
      10_000,
    );
    expect(result.whiteTimeMs).toBe(180_000);
    expect(result.blackTimeMs).toBe(180_000);
    expect(result.nextTurnStartedAtMs).toBe(10_000);
    expect(result.flagged).toBe(false);
  });

  it('subtracts elapsed time and adds increment on normal moves', () => {
    const result = applyMoveToClock(
      {
        whiteTimeMs: 60_000,
        blackTimeMs: 60_000,
        turn: 'b',
        turnStartedAtMs: 10_000,
        incrementMs: 2_000,
        plyCount: 1,
        status: 'active',
      },
      15_500,
    );
    expect(result.blackTimeMs).toBe(56_500);
    expect(result.whiteTimeMs).toBe(60_000);
    expect(result.flagged).toBe(false);
  });

  it('flags instead of adding increment when time runs out', () => {
    const result = applyMoveToClock(
      {
        whiteTimeMs: 5_000,
        blackTimeMs: 60_000,
        turn: 'w',
        turnStartedAtMs: 10_000,
        incrementMs: 2_000,
        plyCount: 2,
        status: 'active',
      },
      15_000,
    );
    expect(result.whiteTimeMs).toBe(0);
    expect(result.flagged).toBe(true);
  });

  it('detects flag in computeEffectiveClocks', () => {
    const effective = computeEffectiveClocks(
      {
        whiteTimeMs: 3_000,
        blackTimeMs: 60_000,
        turn: 'w',
        turnStartedAtMs: 1_000,
        incrementMs: 0,
        plyCount: 4,
        status: 'active',
      },
      4_500,
    );
    expect(effective.whiteTimeMs).toBe(0);
    expect(effective.flagged).toBe('w');
  });

  it('formats clocks with tenths below 10 seconds', () => {
    expect(formatClock(300_000)).toBe('5:00');
    expect(formatClock(65_000)).toBe('1:05');
    expect(formatClock(9_450)).toBe('0:09.4');
    expect(formatClock(0)).toBe('0:00.0');
  });
});
