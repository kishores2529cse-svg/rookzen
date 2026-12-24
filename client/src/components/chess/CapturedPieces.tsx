import type { Color, PieceSymbol } from '@rookzen/shared';

const GLYPHS: Record<PieceSymbol, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  k: '♚',
};

interface CapturedPiecesProps {
  pieces: PieceSymbol[];
  advantage: number;
  capturedColor: Color;
}

export function CapturedPieces({ pieces, advantage, capturedColor }: CapturedPiecesProps) {
  if (pieces.length === 0 && advantage <= 0) {
    return <span className="text-[11px] text-ink-3 min-h-[16px]" aria-hidden="true" />;
  }

  return (
    <div
      className="flex items-center gap-1 min-h-[16px] flex-wrap"
      aria-label={`Captured pieces${advantage > 0 ? `, ahead by ${advantage}` : ''}`}
    >
      <span
        className={`flex items-center -space-x-1 text-[13px] leading-none select-none ${
          capturedColor === 'w' ? 'text-ink-2' : 'text-ink-3'
        }`}
      >
        {pieces.map((p, idx) => (
          <span key={`${p}-${idx}`} aria-hidden="true">
            {GLYPHS[p]}
          </span>
        ))}
      </span>
      {advantage > 0 && (
        <span className="font-mono text-[11px] font-medium text-ink-2 tabular-nums ml-0.5">
          +{advantage}
        </span>
      )}
    </div>
  );
}
