import { GLICKO2_SCALE, GLICKO2_TAU } from './constants.js';
import type { RatingState } from './types.js';

export interface Glicko2OpponentResult {
  rating: number;
  rd: number;
  /** 1 = win, 0.5 = draw, 0 = loss */
  score: 0 | 0.5 | 1;
}

const EPSILON = 0.000001;

function g(phi: number): number {
  return 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
}

function E(mu: number, muJ: number, phiJ: number): number {
  return 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));
}

/**
 * Pure TypeScript implementation of Mark Glickman's Glicko-2 rating system.
 * Reference: http://www.glicko.net/glicko/glicko2.pdf
 */
export function calculateGlicko2(
  player: RatingState,
  results: Glicko2OpponentResult[],
  tau: number = GLICKO2_TAU,
): RatingState {
  const mu = (player.rating - 1500) / GLICKO2_SCALE;
  const phi = player.rd / GLICKO2_SCALE;
  const sigma = player.volatility;

  if (results.length === 0) {
    const phiStar = Math.sqrt(phi * phi + sigma * sigma);
    return {
      rating: player.rating,
      rd: Math.min(350, Math.max(30, phiStar * GLICKO2_SCALE)),
      volatility: sigma,
      games: player.games,
    };
  }

  let vInv = 0;
  let deltaSum = 0;

  for (const opp of results) {
    const muJ = (opp.rating - 1500) / GLICKO2_SCALE;
    const phiJ = opp.rd / GLICKO2_SCALE;
    const gPhiJ = g(phiJ);
    const eVal = E(mu, muJ, phiJ);
    vInv += gPhiJ * gPhiJ * eVal * (1 - eVal);
    deltaSum += gPhiJ * (opp.score - eVal);
  }

  const v = 1 / vInv;
  const delta = v * deltaSum;
  const a = Math.log(sigma * sigma);

  const f = (x: number): number => {
    const ex = Math.exp(x);
    const phi2 = phi * phi;
    const num1 = ex * (delta * delta - phi2 - v - ex);
    const den1 = 2 * Math.pow(phi2 + v + ex, 2);
    return num1 / den1 - (x - a) / (tau * tau);
  };

  let A = a;
  let B: number;

  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * tau) < 0 && k < 100) {
      k += 1;
    }
    B = a - k * tau;
  }

  let fA = f(A);
  let fB = f(B);

  let iterations = 0;
  while (Math.abs(B - A) > EPSILON && iterations < 100) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA = fA / 2;
    }
    B = C;
    fB = fC;
    iterations += 1;
  }

  const sigmaPrime = Math.exp(A / 2);
  const phiStar = Math.sqrt(phi * phi + sigmaPrime * sigmaPrime);
  const phiPrime = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muPrime = mu + phiPrime * phiPrime * deltaSum;

  const newRating = Math.round(muPrime * GLICKO2_SCALE + 1500);
  const newRd = Math.round(Math.min(350, Math.max(30, phiPrime * GLICKO2_SCALE)) * 100) / 100;
  const newVolatility = Math.round(sigmaPrime * 1_000_000) / 1_000_000;

  return {
    rating: Math.max(100, newRating),
    rd: newRd,
    volatility: newVolatility,
    games: player.games + results.length,
  };
}

export interface HeadToHeadUpdate {
  white: RatingState;
  black: RatingState;
  whiteDelta: number;
  blackDelta: number;
}

export function updatePairRatings(
  white: RatingState,
  black: RatingState,
  result: '1-0' | '0-1' | '1/2-1/2',
): HeadToHeadUpdate {
  const whiteScore: 0 | 0.5 | 1 = result === '1-0' ? 1 : result === '0-1' ? 0 : 0.5;
  const blackScore: 0 | 0.5 | 1 = result === '1-0' ? 0 : result === '0-1' ? 1 : 0.5;

  const newWhite = calculateGlicko2(white, [{ rating: black.rating, rd: black.rd, score: whiteScore }]);
  const newBlack = calculateGlicko2(black, [{ rating: white.rating, rd: white.rd, score: blackScore }]);

  return {
    white: newWhite,
    black: newBlack,
    whiteDelta: newWhite.rating - white.rating,
    blackDelta: newBlack.rating - black.rating,
  };
}
