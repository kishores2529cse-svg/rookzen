import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import {
  computeCapturedPieces,
  detectDrawOrMate,
  formatPgnWithHeaders,
  isPromotionMove,
} from '../chess-utils.js';

describe('Chess rules & helpers', () => {
  it('allows kingside and queenside castling', () => {
    const chess = new Chess('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1');
    const wk = chess.move('O-O');
    expect(wk.isKingsideCastle()).toBe(true);
    const bq = chess.move('O-O-O');
    expect(bq.isQueensideCastle()).toBe(true);
  });

  it('handles en passant capture properly', () => {
    const chess = new Chess();
    chess.move('e4');
    chess.move('a6');
    chess.move('e5');
    chess.move('d5');
    const ep = chess.move({ from: 'e5', to: 'd6' });
    expect(ep.isEnPassant()).toBe(true);
    expect(chess.get('d5')).toBeUndefined();
    const captured = computeCapturedPieces(chess.fen());
    expect(captured.whiteCaptured).toEqual(['p']);
    expect(captured.materialDiff).toBe(1);
  });

  it('detects promotion moves and supports underpromotion', () => {
    const fen = '7k/P7/8/8/8/8/8/4K3 w - - 0 1';
    expect(isPromotionMove(fen, 'a7', 'a8')).toBe(true);
    expect(isPromotionMove(fen, 'e1', 'e2')).toBe(false);
    const chess = new Chess(fen);
    const m = chess.move({ from: 'a7', to: 'a8', promotion: 'n' });
    expect(m.promotion).toBe('n');
    expect(chess.get('a8')?.type).toBe('n');
  });

  it('detects checkmate (Fool’s mate)', () => {
    const chess = new Chess();
    chess.move('f3');
    chess.move('e5');
    chess.move('g4');
    chess.move('Qh4#');
    expect(detectDrawOrMate(chess)).toEqual({
      result: '0-1',
      termination: 'checkmate',
    });
  });

  it('detects stalemate', () => {
    const chess = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(detectDrawOrMate(chess)).toEqual({
      result: '1/2-1/2',
      termination: 'stalemate',
    });
  });

  it('detects threefold repetition', () => {
    const chess = new Chess();
    for (let i = 0; i < 2; i += 1) {
      chess.move('Nf3');
      chess.move('Nf6');
      chess.move('Ng1');
      chess.move('Ng8');
    }
    expect(detectDrawOrMate(chess)).toEqual({
      result: '1/2-1/2',
      termination: 'threefold',
    });
  });

  it('detects fifty-move draw', () => {
    const chess = new Chess('4k3/8/8/8/8/8/4R3/4K3 w - - 100 70');
    expect(detectDrawOrMate(chess)).toEqual({
      result: '1/2-1/2',
      termination: 'fifty_move',
    });
  });

  it('detects insufficient material', () => {
    const chess = new Chess('4k3/8/8/8/8/8/4N3/4K3 w - - 0 1');
    expect(detectDrawOrMate(chess)).toEqual({
      result: '1/2-1/2',
      termination: 'insufficient_material',
    });
  });

  it('formats PGN with standard headers', () => {
    const pgn = formatPgnWithHeaders({
      whiteName: 'Alice',
      blackName: 'Bob',
      whiteRating: 1510,
      blackRating: 1495,
      result: '1-0',
      timeControlLabel: '3+2',
      initialSeconds: 180,
      incrementSeconds: 2,
      movesSan: ['e4', 'e5', 'Nf3'],
      termination: 'resignation',
      date: new Date('2026-12-24T00:00:00Z'),
    });
    expect(pgn).toContain('[Event "RookZen 3+2 Game"]');
    expect(pgn).toContain('[TimeControl "180+2"]');
    expect(pgn).toContain('1. e4 e5 2. Nf3 1-0');
  });
});
