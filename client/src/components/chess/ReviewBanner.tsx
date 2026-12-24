import { ChevronLeft, ChevronRight, SkipForward, X } from 'lucide-react';
import type { AnalyzedPly, MatchAnalysisResult, MoveClassification } from '@rookzen/shared';

interface ReviewBannerProps {
  analysis: MatchAnalysisResult;
  viewPly: number;
  onSelectPly: (ply: number) => void;
  onOpenSummary: () => void;
  onExitReview: () => void;
}

const BADGE_MAP: Record<
  MoveClassification,
  { label: string; badgeBg: string; symbol: string }
> = {
  great: { label: 'Great', badgeBg: 'bg-[#4f86c6]', symbol: '!' },
  best: { label: 'Best', badgeBg: 'bg-[#5c9e47]', symbol: '★' },
  excellent: { label: 'Excellent', badgeBg: 'bg-[#6fa650]', symbol: '✓' },
  good: { label: 'Good', badgeBg: 'bg-[#5e7362]', symbol: '✓' },
  mistake: { label: 'Mistake', badgeBg: 'bg-[#d98c2b]', symbol: '?' },
  miss: { label: 'Miss', badgeBg: 'bg-[#d86452]', symbol: '×' },
  blunder: { label: 'Blunder', badgeBg: 'bg-[#cc3c35]', symbol: '??' },
};

function formatEval(ply: AnalyzedPly): string {
  if (ply.mateWhite !== null) {
    return `${ply.mateWhite > 0 ? '+' : '-'}M${Math.abs(ply.mateWhite)}`;
  }
  const pawns = ply.evalCpWhite / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

function formatBestUci(uci: string | null): string | null {
  if (!uci || uci.length < 4) return null;
  const promo = uci.length > 4 ? `=${uci[4].toUpperCase()}` : '';
  return `${uci.slice(0, 2)}→${uci.slice(2, 4)}${promo}`;
}

export function ReviewBanner({
  analysis,
  viewPly,
  onSelectPly,
  onOpenSummary,
  onExitReview,
}: ReviewBannerProps) {
  const current = viewPly > 0 ? analysis.plies[viewPly - 1] ?? null : null;
  const badge = current ? BADGE_MAP[current.classification] : null;
  const bestHint =
    current &&
    current.classification !== 'best' &&
    current.classification !== 'great' &&
    current.bestMoveUci &&
    current.bestMoveUci !== current.uci
      ? formatBestUci(current.bestMoveUci)
      : null;

  const findNextIssue = () => {
    const next = analysis.plies.find(
      (p) =>
        p.ply > viewPly &&
        (p.classification === 'mistake' ||
          p.classification === 'miss' ||
          p.classification === 'blunder'),
    );
    if (next) {
      onSelectPly(next.ply);
      return;
    }
    const first = analysis.plies.find(
      (p) =>
        p.classification === 'mistake' ||
        p.classification === 'miss' ||
        p.classification === 'blunder',
    );
    if (first) onSelectPly(first.ply);
  };

  const hasIssues = analysis.plies.some(
    (p) =>
      p.classification === 'mistake' ||
      p.classification === 'miss' ||
      p.classification === 'blunder',
  );

  return (
    <div className="mt-2 rz-card p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {current && badge ? (
            <>
              <span
                className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white shrink-0 ${badge.badgeBg}`}
              >
                {badge.symbol}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink truncate">
                  {Math.ceil(current.ply / 2)}
                  {current.color === 'w' ? '. ' : '... '}
                  {current.san} — {badge.label}
                </p>
                <p className="text-xs text-ink-3 font-mono tabular-nums">
                  Eval {formatEval(current)} · Move accuracy {current.accuracy.toFixed(0)}%
                  {bestHint ? ` · Best was ${bestHint}` : ''}
                </p>
              </div>
            </>
          ) : (
            <div>
              <p className="text-sm font-medium text-ink">Game review</p>
              <p className="text-xs text-ink-3">
                Starting position · Step through moves or jump to a mistake.
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onExitReview}
          aria-label="Exit review mode"
          className="rz-btn-ghost rounded-[6px] p-1.5 shrink-0"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectPly(Math.max(0, viewPly - 1))}
          disabled={viewPly <= 0}
          className="rz-btn-secondary inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1.5 text-xs"
        >
          <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
          Prev
        </button>
        <button
          type="button"
          onClick={() => onSelectPly(Math.min(analysis.totalPlies, viewPly + 1))}
          disabled={viewPly >= analysis.totalPlies}
          className="rz-btn-primary inline-flex items-center gap-1 rounded-[7px] px-3 py-1.5 text-xs font-medium"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
        {hasIssues && (
          <button
            type="button"
            onClick={findNextIssue}
            className="rz-btn-secondary inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1.5 text-xs"
          >
            <SkipForward className="w-3.5 h-3.5" strokeWidth={1.5} />
            Next mistake
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSummary}
          className="rz-btn-ghost ml-auto rounded-[7px] px-2.5 py-1.5 text-xs"
        >
          Summary
        </button>
      </div>
    </div>
  );
}
