import { useEffect } from 'react';
import type { Color, PromotionPiece } from '@rookzen/shared';

interface PromotionModalProps {
  color: Color;
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

const PROMO_PIECES: Array<{ key: PromotionPiece; label: string; glyphW: string; glyphB: string }> = [
  { key: 'q', label: 'Queen', glyphW: '♕', glyphB: '♛' },
  { key: 'r', label: 'Rook', glyphW: '♖', glyphB: '♜' },
  { key: 'b', label: 'Bishop', glyphW: '♗', glyphB: '♝' },
  { key: 'n', label: 'Knight', glyphW: '♘', glyphB: '♞' },
];

export function PromotionModal({ color, onSelect, onCancel }: PromotionModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Choose promotion piece"
      onClick={onCancel}
    >
      <div
        className="rz-card w-full max-w-[300px] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-sm font-medium text-ink mb-3">Promote pawn to</h2>
        <div className="grid grid-cols-4 gap-2">
          {PROMO_PIECES.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => onSelect(p.key)}
              aria-label={`Promote to ${p.label}`}
              className="rz-btn-secondary flex flex-col items-center justify-center gap-1 rounded-[10px] py-3 text-ink"
            >
              <span className="text-3xl leading-none" aria-hidden="true">
                {color === 'w' ? p.glyphW : p.glyphB}
              </span>
              <span className="text-[11px] text-ink-2">{p.label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rz-btn-ghost mt-3 w-full rounded-[8px] py-2 text-xs"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
