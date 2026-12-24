import { Chess } from 'chess.js';
import { getBotLevel } from '@rookzen/shared';

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set(['c3', 'd3', 'e3', 'f3', 'c6', 'd6', 'e6', 'f6']);

function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();
  for (const row of board) {
    for (const sq of row) {
      if (!sq) continue;
      let val = PIECE_VALUES[sq.type] ?? 0;
      if (sq.type === 'p' || sq.type === 'n' || sq.type === 'b') {
        if (CENTER_SQUARES.has(sq.square)) val += 22;
        else if (EXTENDED_CENTER.has(sq.square)) val += 10;
      }
      if (sq.type === 'p') {
        const rank = Number(sq.square[1]);
        val += sq.color === 'w' ? (rank - 2) * 6 : (7 - rank) * 6;
      }
      score += sq.color === 'w' ? val : -val;
    }
  }
  return score;
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess);
  }

  const moves = chess.moves({ verbose: true });
  // Order captures and checks first for better alpha-beta pruning
  moves.sort((a, b) => {
    const sa = (a.captured ? 10 : 0) + (a.promotion ? 9 : 0) + (a.san.includes('+') ? 3 : 0);
    const sb = (b.captured ? 10 : 0) + (b.promotion ? 9 : 0) + (b.san.includes('+') ? 3 : 0);
    return sb - sa;
  });

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = minimax(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = minimax(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

/**
 * Lightweight, fast server-side bot move selector for online bot-offered games
 * (the browser uses Stockfish WASM for dedicated vs-computer games).
 */
export function chooseServerBotMove(
  fen: string,
  level: number,
): { from: string; to: string; promotion?: string } | null {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;

  const bot = getBotLevel(level);
  if (bot.randomness > 0 && Math.random() < bot.randomness) {
    const pick = moves[Math.floor(Math.random() * moves.length)];
    return { from: pick.from, to: pick.to, promotion: pick.promotion };
  }

  const maximizing = chess.turn() === 'w';
  const searchDepth = level <= 2 ? 1 : level <= 4 ? 2 : 2;
  const scored: Array<{ move: (typeof moves)[number]; score: number }> = [];

  for (const m of moves) {
    chess.move(m);
    const base = minimax(chess, searchDepth - 1, -Infinity, Infinity, !maximizing);
    chess.undo();
    const jitter = (Math.random() - 0.5) * (level <= 2 ? 80 : level <= 4 ? 20 : 6);
    scored.push({ move: m, score: base + jitter });
  }

  scored.sort((a, b) => (maximizing ? b.score - a.score : a.score - b.score));
  const best = scored[0].move;
  return { from: best.from, to: best.to, promotion: best.promotion };
}
