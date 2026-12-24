import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import {
  findKingSquare,
  isPromotionMove,
  type Color,
  type Orientation,
  type PromotionPiece,
} from '@rookzen/shared';
import { PromotionModal } from './PromotionModal';

export interface Premove {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

interface ChessBoardViewProps {
  fen: string;
  orientation: Orientation;
  /** Which color the local player controls. 'both' for local pass-and-play, null for spectator/readonly */
  playableColor: Color | 'both' | null;
  lastMove?: { from: string; to: string } | null;
  showCoordinates?: boolean;
  premovesEnabled?: boolean;
  premove?: Premove | null;
  onPremoveChange?: (premove: Premove | null) => void;
  onMove: (move: { from: string; to: string; promotion?: PromotionPiece }) => boolean;
  isViewingHistory?: boolean;
  arrows?: Array<{ startSquare: string; endSquare: string; color: string }>;
  boardId?: string;
}

export function ChessBoardView({
  fen,
  orientation,
  playableColor,
  lastMove,
  showCoordinates = true,
  premovesEnabled = true,
  premove = null,
  onPremoveChange,
  onMove,
  isViewingHistory = false,
  arrows,
  boardId = 'rookzen-board',
}: ChessBoardViewProps) {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: Color;
  } | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const turn = chess.turn();
  const isMyTurn =
    !isViewingHistory &&
    playableColor !== null &&
    (playableColor === 'both' || playableColor === turn);

  const canPremove =
    !isViewingHistory &&
    premovesEnabled &&
    playableColor !== null &&
    playableColor !== 'both' &&
    playableColor !== turn;

  // Clear selection when position or history view changes
  useEffect(() => {
    setSelectedSquare(null);
  }, [fen, isViewingHistory]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !isMyTurn) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    try {
      const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
      for (const m of moves) {
        map.set(m.to, Boolean(m.captured) || m.isEnPassant());
      }
    } catch {
      // Ignore invalid square
    }
    return map;
  }, [chess, selectedSquare, isMyTurn]);

  const checkSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    return findKingSquare(chess, turn);
  }, [chess, turn]);

  const attemptMove = useCallback(
    (from: string, to: string): boolean => {
      if (from === to) return false;

      if (isMyTurn) {
        if (isPromotionMove(fen, from, to)) {
          setPendingPromotion({ from, to, color: turn });
          setSelectedSquare(null);
          return false;
        }
        const ok = onMove({ from, to });
        if (ok) {
          setSelectedSquare(null);
          onPremoveChange?.(null);
        }
        return ok;
      }

      if (canPremove) {
        const piece = chess.get(from as Square);
        if (!piece || piece.color !== playableColor) return false;
        const isPawnPromo =
          piece.type === 'p' &&
          ((piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1'));
        onPremoveChange?.({
          from,
          to,
          promotion: isPawnPromo ? 'q' : undefined,
        });
        setSelectedSquare(null);
        return false; // Snap back visually until opponent moves; highlighted in blue
      }

      return false;
    },
    [isMyTurn, canPremove, fen, turn, onMove, chess, playableColor, onPremoveChange],
  );

  const handleSquareClick = useCallback(
    ({ square }: { square: string }) => {
      if (isViewingHistory || playableColor === null) return;

      // Clear existing premove if clicking empty/own while premove active on same square
      if (premove && !selectedSquare && square === premove.to) {
        onPremoveChange?.(null);
        return;
      }

      const piece = chess.get(square as Square);

      if (selectedSquare) {
        if (selectedSquare === square) {
          setSelectedSquare(null);
          return;
        }
        if (isMyTurn && legalTargets.has(square)) {
          attemptMove(selectedSquare, square);
          return;
        }
        if (canPremove && (!piece || piece.color !== playableColor)) {
          attemptMove(selectedSquare, square);
          return;
        }
      }

      // Select piece if it belongs to playable color
      if (
        piece &&
        (playableColor === 'both' ? piece.color === turn : piece.color === playableColor)
      ) {
        setSelectedSquare(square);
      } else {
        setSelectedSquare(null);
        if (premove && canPremove) {
          onPremoveChange?.(null);
        }
      }
    },
    [
      isViewingHistory,
      playableColor,
      chess,
      selectedSquare,
      isMyTurn,
      canPremove,
      legalTargets,
      attemptMove,
      turn,
      premove,
      onPremoveChange,
    ],
  );

  const handlePieceDrop = useCallback(
    ({ sourceSquare, targetSquare }: { sourceSquare: string; targetSquare: string | null }) => {
      if (!targetSquare || isViewingHistory || playableColor === null) return false;
      return attemptMove(sourceSquare, targetSquare);
    },
    [attemptMove, isViewingHistory, playableColor],
  );

  const handleCanDragPiece = useCallback(
    ({ square }: { square: string | null }) => {
      if (!square || isViewingHistory || playableColor === null) return false;
      const piece = chess.get(square as Square);
      if (!piece) return false;
      if (playableColor === 'both') return piece.color === turn;
      if (piece.color !== playableColor) return false;
      return isMyTurn || canPremove;
    },
    [chess, isViewingHistory, playableColor, turn, isMyTurn, canPremove],
  );

  const squareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};

    if (lastMove) {
      styles[lastMove.from] = { backgroundColor: 'var(--rz-sq-highlight)' };
      styles[lastMove.to] = { backgroundColor: 'var(--rz-sq-highlight)' };
    }

    if (premove) {
      styles[premove.from] = { backgroundColor: 'var(--rz-sq-premove)' };
      styles[premove.to] = { backgroundColor: 'var(--rz-sq-premove)' };
    }

    if (selectedSquare) {
      styles[selectedSquare] = { backgroundColor: 'var(--rz-sq-selected)' };
    }

    if (checkSquare) {
      styles[checkSquare] = { background: 'var(--rz-sq-check)' };
    }

    for (const [target, isCapture] of legalTargets.entries()) {
      styles[target] = {
        ...styles[target],
        backgroundImage: isCapture
          ? 'radial-gradient(circle, transparent 58%, rgba(28, 32, 30, 0.34) 60%, rgba(28, 32, 30, 0.34) 76%, transparent 78%)'
          : 'radial-gradient(circle, rgba(28, 32, 30, 0.28) 22%, transparent 24%)',
      };
    }

    return styles;
  }, [lastMove, premove, selectedSquare, checkSquare, legalTargets]);

  const turnAnnouncement = useMemo(() => {
    if (chess.isCheckmate()) return `Checkmate. ${turn === 'w' ? 'Black' : 'White'} wins.`;
    if (chess.isDraw()) return 'Game drawn.';
    const side = turn === 'w' ? 'White' : 'Black';
    return `${side} to move${chess.inCheck() ? ', in check' : ''}.`;
  }, [chess, turn]);

  return (
    <div className="relative w-full aspect-square select-none touch-none">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {turnAnnouncement}
      </div>
      <div
        className="w-full h-full overflow-hidden rounded-[8px] border border-line-strong"
        role="region"
        aria-label={`Chessboard, ${orientation} side at bottom`}
      >
        <Chessboard
          options={{
            id: boardId,
            position: fen,
            boardOrientation: orientation,
            showNotation: showCoordinates,
            allowDragging: !isViewingHistory && playableColor !== null,
            allowDrawingArrows: true,
            clearArrowsOnClick: true,
            arrows: arrows ?? [],
            animationDurationInMs: 140,
            lightSquareStyle: { backgroundColor: 'var(--rz-sq-light)' },
            darkSquareStyle: { backgroundColor: 'var(--rz-sq-dark)' },
            squareStyles,
            canDragPiece: handleCanDragPiece,
            onPieceDrop: handlePieceDrop,
            onSquareClick: handleSquareClick,
            onSquareRightClick: () => {
              if (premove) onPremoveChange?.(null);
            },
          }}
        />
      </div>

      {pendingPromotion && (
        <PromotionModal
          color={pendingPromotion.color}
          onSelect={(piece) => {
            const pending = pendingPromotion;
            setPendingPromotion(null);
            onMove({ from: pending.from, to: pending.to, promotion: piece });
          }}
          onCancel={() => setPendingPromotion(null)}
        />
      )}
    </div>
  );
}
