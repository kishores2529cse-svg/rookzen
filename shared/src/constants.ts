import type { BotLevel, PieceSymbol, RatingState, TimeControl } from './types.js';

export const APP_NAME = 'RookZen';

export const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const TIME_CONTROLS: readonly TimeControl[] = [
  { label: '1+0', initialMs: 60_000, incrementMs: 0, category: 'bullet', name: 'Bullet' },
  { label: '3+2', initialMs: 180_000, incrementMs: 2_000, category: 'blitz', name: 'Blitz' },
  { label: '5+0', initialMs: 300_000, incrementMs: 0, category: 'blitz', name: 'Blitz' },
  { label: '10+0', initialMs: 600_000, incrementMs: 0, category: 'rapid', name: 'Rapid' },
  { label: '15+10', initialMs: 900_000, incrementMs: 10_000, category: 'classical', name: 'Classical' },
] as const;

export const TIME_CONTROL_MAP: Record<TimeControl['label'], TimeControl> = {
  '1+0': TIME_CONTROLS[0],
  '3+2': TIME_CONTROLS[1],
  '5+0': TIME_CONTROLS[2],
  '10+0': TIME_CONTROLS[3],
  '15+10': TIME_CONTROLS[4],
};

export const BOT_LEVELS: readonly BotLevel[] = [
  {
    level: 1,
    name: 'Milo',
    title: 'Beginner',
    approxRating: 550,
    skillLevel: 0,
    depth: 1,
    moveTimeMs: 120,
    description: 'Learns the ropes and leaves occasional openings.',
    randomness: 0.42,
  },
  {
    level: 2,
    name: 'Nora',
    title: 'Casual',
    approxRating: 900,
    skillLevel: 3,
    depth: 2,
    moveTimeMs: 200,
    description: 'Spots simple captures and enjoys active pieces.',
    randomness: 0.22,
  },
  {
    level: 3,
    name: 'Tomas',
    title: 'Club',
    approxRating: 1250,
    skillLevel: 7,
    depth: 4,
    moveTimeMs: 320,
    description: 'Solid opening habits and punishes hung pieces.',
    randomness: 0.08,
  },
  {
    level: 4,
    name: 'Sora',
    title: 'Intermediate',
    approxRating: 1600,
    skillLevel: 12,
    depth: 7,
    moveTimeMs: 500,
    description: 'Finds two- and three-move tactics reliably.',
    randomness: 0.02,
  },
  {
    level: 5,
    name: 'Hector',
    title: 'Advanced',
    approxRating: 1950,
    skillLevel: 16,
    depth: 10,
    moveTimeMs: 750,
    description: 'Positional pressure with crisp endgame technique.',
    randomness: 0,
  },
  {
    level: 6,
    name: 'Aurelia',
    title: 'Master',
    approxRating: 2350,
    skillLevel: 20,
    depth: 13,
    moveTimeMs: 1000,
    description: 'Unforgiving Stockfish calculation.',
    randomness: 0,
  },
] as const;

export function getBotLevel(level: number): BotLevel {
  return BOT_LEVELS.find((b) => b.level === level) ?? BOT_LEVELS[2];
}

export const RATING_DEFAULTS: RatingState = {
  rating: 1500,
  rd: 350,
  volatility: 0.06,
  games: 0,
};

export const GLICKO2_TAU = 0.5;
export const GLICKO2_SCALE = 173.7178;

export const ABANDONMENT_TIMEOUT_MS = 60_000;
export const BOT_OFFER_AFTER_MS = 20_000;
export const MAX_CHAT_LENGTH = 300;
export const LOW_TIME_THRESHOLD_MS = 10_000;

export const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};
