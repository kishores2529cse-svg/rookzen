import { Chess } from 'chess.js';
import { PIECE_VALUES } from './constants.js';
import type { CapturedPiecesSummary, GameTermination, PieceSymbol } from './types.js';

const START_COUNTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  p: 8,
  n: 2,
  b: 2,
  r: 2,
  q: 1,
};

const PIECE_ORDER: Exclude<PieceSymbol, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];

/**
 * Computes captured pieces for each side directly from the current board position.
 * Works cleanly with promotions, en passant, and arbitrary FENs.
 */
export function computeCapturedPieces(fen: string): CapturedPiecesSummary {
  const chess = new Chess(fen);
  const board = chess.board();

  const whiteRemaining: Record<Exclude<PieceSymbol, 'k'>, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const blackRemaining: Record<Exclude<PieceSymbol, 'k'>, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };

  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const row of board) {
    for (const sq of row) {
      if (!sq || sq.type === 'k') continue;
      if (sq.color === 'w') {
        whiteRemaining[sq.type] += 1;
        whiteMaterial += PIECE_VALUES[sq.type];
      } else {
        blackRemaining[sq.type] += 1;
        blackMaterial += PIECE_VALUES[sq.type];
      }
    }
  }

  const whiteCaptured: PieceSymbol[] = [];
  const blackCaptured: PieceSymbol[] = [];

  for (const piece of PIECE_ORDER) {
    const blackLost = Math.max(0, START_COUNTS[piece] - blackRemaining[piece]);
    for (let i = 0; i < blackLost; i += 1) {
      whiteCaptured.push(piece);
    }
    const whiteLost = Math.max(0, START_COUNTS[piece] - whiteRemaining[piece]);
    for (let i = 0; i < whiteLost; i += 1) {
      blackCaptured.push(piece);
    }
  }

  return {
    whiteCaptured,
    blackCaptured,
    materialDiff: whiteMaterial - blackMaterial,
  };
}

export function isPromotionMove(fen: string, from: string, to: string): boolean {
  const chess = new Chess(fen);
  const piece = chess.get(from as Parameters<Chess['get']>[0]);
  if (!piece || piece.type !== 'p') return false;
  const targetRank = to[1];
  if ((piece.color === 'w' && targetRank !== '8') || (piece.color === 'b' && targetRank !== '1')) {
    return false;
  }
  const moves = chess.moves({ square: from as Parameters<Chess['moves']>[0] extends { square?: infer S } ? S : never, verbose: true });
  return moves.some((m) => m.to === to && Boolean(m.promotion));
}

export function detectDrawOrMate(chess: Chess): {
  result: '1-0' | '0-1' | '1/2-1/2';
  termination: GameTermination;
} | null {
  if (chess.isCheckmate()) {
    return {
      result: chess.turn() === 'w' ? '0-1' : '1-0',
      termination: 'checkmate',
    };
  }
  if (chess.isStalemate()) {
    return { result: '1/2-1/2', termination: 'stalemate' };
  }
  if (chess.isThreefoldRepetition()) {
    return { result: '1/2-1/2', termination: 'threefold' };
  }
  if (chess.isDrawByFiftyMoves()) {
    return { result: '1/2-1/2', termination: 'fifty_move' };
  }
  if (chess.isInsufficientMaterial()) {
    return { result: '1/2-1/2', termination: 'insufficient_material' };
  }
  if (chess.isDraw()) {
    return { result: '1/2-1/2', termination: 'draw_agreement' };
  }
  return null;
}

export function formatTermination(termination: GameTermination | null): string {
  switch (termination) {
    case 'checkmate':
      return 'Checkmate';
    case 'resignation':
      return 'Resignation';
    case 'timeout':
      return 'Time out';
    case 'abandonment':
      return 'Opponent left';
    case 'draw_agreement':
      return 'Draw agreed';
    case 'stalemate':
      return 'Stalemate';
    case 'threefold':
      return 'Threefold repetition';
    case 'fifty_move':
      return '50-move rule';
    case 'insufficient_material':
      return 'Insufficient material';
    case 'abort':
      return 'Game aborted';
    default:
      return 'Game over';
  }
}

export function formatResultLabel(
  result: '1-0' | '0-1' | '1/2-1/2' | '*' | null,
  playerColor?: 'w' | 'b' | null,
): string {
  if (!result || result === '*') return 'In progress';
  if (result === '1/2-1/2') return 'Draw';
  if (!playerColor) {
    return result === '1-0' ? 'White won' : 'Black won';
  }
  const whiteWon = result === '1-0';
  return (playerColor === 'w') === whiteWon ? 'You won' : 'You lost';
}

export function buildMovePairs(sans: string[]): Array<{ number: number; white: string; black?: string }> {
  const pairs: Array<{ number: number; white: string; black?: string }> = [];
  for (let i = 0; i < sans.length; i += 2) {
    pairs.push({
      number: Math.floor(i / 2) + 1,
      white: sans[i],
      black: sans[i + 1],
    });
  }
  return pairs;
}

export function formatPgnWithHeaders(params: {
  whiteName: string;
  blackName: string;
  whiteRating?: number;
  blackRating?: number;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  timeControlLabel: string;
  initialSeconds: number;
  incrementSeconds: number;
  date?: Date;
  movesSan: string[];
  termination?: GameTermination | null;
  siteUrl?: string;
}): string {
  const d = params.date ?? new Date();
  const dateStr = `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}`;
  const chess = new Chess();
  for (const san of params.movesSan) {
    chess.move(san);
  }
  const headers: string[] = [
    `[Event "RookZen ${params.timeControlLabel} Game"]`,
    `[Site "${params.siteUrl ?? 'https://rookzen.app'}"]`,
    `[Date "${dateStr}"]`,
    `[White "${params.whiteName.replace(/"/g, '')}"]`,
    `[Black "${params.blackName.replace(/"/g, '')}"]`,
    `[Result "${params.result}"]`,
    `[TimeControl "${params.initialSeconds}+${params.incrementSeconds}"]`,
  ];
  if (params.whiteRating) headers.push(`[WhiteElo "${params.whiteRating}"]`);
  if (params.blackRating) headers.push(`[BlackElo "${params.blackRating}"]`);
  if (params.termination) headers.push(`[Termination "${formatTermination(params.termination)}"]`);

  const pairs = buildMovePairs(params.movesSan);
  const moveText = pairs
    .map((p) => (p.black ? `${p.number}. ${p.white} ${p.black}` : `${p.number}. ${p.white}`))
    .join(' ');

  return `${headers.join('\n')}\n\n${moveText ? `${moveText} ` : ''}${params.result}\n`;
}

export function findKingSquare(chess: Chess, color: 'w' | 'b'): string | null {
  const board = chess.board();
  for (const row of board) {
    for (const sq of row) {
      if (sq && sq.type === 'k' && sq.color === color) {
        return sq.square;
      }
    }
  }
  return null;
}
