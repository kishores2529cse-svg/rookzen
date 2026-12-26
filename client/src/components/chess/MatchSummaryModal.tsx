import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Download,
  Loader2,
  Play,
  RotateCcw,
  Share2,
  Star,
  ThumbsUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  formatTermination,
  type Color,
  type GameResult,
  type GameTermination,
  type MatchAnalysisResult,
  type MoveClassification,
} from '@rookzen/shared';

interface PlayerSummaryInfo {
  name: string;
  rating: number | null;
  ratingDelta?: number | null;
  isBot?: boolean;
  avatarUrl?: string | null;
}

interface MatchSummaryModalProps {
  open: boolean;
  result: GameResult;
  termination: GameTermination | null;
  white: PlayerSummaryInfo;
  black: PlayerSummaryInfo;
  playerColor?: Color | null;
  shareUrl?: string | null;
  analysis: MatchAnalysisResult | null;
  analyzing: boolean;
  onClose: () => void;
  onStartReview: () => void;
  onPrimaryAction: () => void;
  primaryActionLabel: string;
  onDownloadPgn: () => void;
  onSelectPly?: (ply: number) => void;
}

const CLASSIFICATION_ROWS: Array<{
  key: MoveClassification;
  label: string;
  badgeColor: string;
  textColor: string;
  icon: typeof Star;
  symbol?: string;
}> = [
  {
    key: 'great',
    label: 'Great',
    badgeColor: 'bg-[#4f86c6]',
    textColor: 'text-[#6ea8ec]',
    icon: Award,
    symbol: '!',
  },
  {
    key: 'best',
    label: 'Best',
    badgeColor: 'bg-[#5c9e47]',
    textColor: 'text-[#78be62]',
    icon: Star,
  },
  {
    key: 'excellent',
    label: 'Excellent',
    badgeColor: 'bg-[#6fa650]',
    textColor: 'text-[#89be6a]',
    icon: ThumbsUp,
  },
  {
    key: 'good',
    label: 'Good',
    badgeColor: 'bg-[#5e7362]',
    textColor: 'text-ink-2',
    icon: Check,
  },
  {
    key: 'mistake',
    label: 'Mistake',
    badgeColor: 'bg-[#d98c2b]',
    textColor: 'text-[#eba244]',
    icon: AlertTriangle,
    symbol: '?',
  },
  {
    key: 'miss',
    label: 'Miss',
    badgeColor: 'bg-[#d86452]',
    textColor: 'text-[#eb7968]',
    icon: XCircle,
    symbol: '×',
  },
  {
    key: 'blunder',
    label: 'Blunder',
    badgeColor: 'bg-[#cc3c35]',
    textColor: 'text-[#ea5952]',
    icon: AlertTriangle,
    symbol: '??',
  },
];

export function MatchSummaryModal({
  open,
  result,
  termination,
  white,
  black,
  playerColor = null,
  shareUrl = null,
  analysis,
  analyzing,
  onClose,
  onStartReview,
  onPrimaryAction,
  primaryActionLabel,
  onDownloadPgn,
  onSelectPly,
}: MatchSummaryModalProps) {
  const [hoveredPly, setHoveredPly] = useState<number | null>(null);
  const [sharedCopied, setSharedCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isCheckmate = termination === 'checkmate';
  const iWon =
    playerColor !== null &&
    ((playerColor === 'w' && result === '1-0') || (playerColor === 'b' && result === '0-1'));
  const iLost =
    playerColor !== null &&
    ((playerColor === 'w' && result === '0-1') || (playerColor === 'b' && result === '1-0'));

  const winnerText =
    result === '1-0'
      ? `${white.name} (White) won`
      : result === '0-1'
        ? `${black.name} (Black) won`
        : result === '1/2-1/2'
          ? 'Match drawn'
          : 'Game ended';

  const headline = isCheckmate
    ? 'CHECKMATE!'
    : result === '1/2-1/2'
      ? 'DRAW'
      : termination === 'abort'
        ? 'ABORTED'
        : iWon
          ? 'YOU WON'
          : iLost
            ? 'GAME OVER'
            : 'VICTORY';

  const handleShare = async () => {
    const summaryText = `${headline} — ${winnerText} (${formatTermination(termination)}) on RookZen`;
    const url = shareUrl ?? window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'RookZen Match', text: summaryText, url });
        setSharedCopied(true);
      } else {
        await navigator.clipboard.writeText(`${summaryText}\n${url}`);
        setSharedCopied(true);
      }
      window.setTimeout(() => setSharedCopied(false), 2200);
    } catch {
      // User cancelled share sheet or clipboard unavailable
    }
  };

  const progressPct =
    analysis && analysis.totalPlies > 0
      ? Math.round((analysis.analyzedPlies / analysis.totalPlies) * 100)
      : 0;

  const hoveredInfo =
    hoveredPly && analysis
      ? analysis.plies.find((p) => p.ply === hoveredPly) ?? null
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label="Match summary and accuracy"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[540px] max-h-[90dvh] flex flex-col overflow-hidden rounded-[16px] border border-white/15 bg-[#161719] text-[#efece6] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Full background layer using the user's attached checkmate royal piece artwork */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-top opacity-35"
          style={{ backgroundImage: "url('/images/checkmate-bg.jpg')" }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-[#161719]/88 to-[#161719]"
        />

        {/* Hero banner showing the 2nd image clearly + CHECKMATE! + who won */}
        <div className="relative z-10 shrink-0 border-b border-white/10">
          <div className="relative h-[170px] sm:h-[200px] overflow-hidden">
            <img
              src="/images/checkmate-bg.jpg"
              alt="Royal chess pieces victory backdrop"
              className="h-full w-full object-cover object-[center_22%]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#161719] via-black/45 to-black/30" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close match summary"
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white/90 hover:bg-black/80 transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <div className="absolute inset-x-0 bottom-0 px-5 pb-4 pt-8 text-center">
              <p className="font-sans text-[28px] sm:text-[34px] font-semibold tracking-[-0.02em] text-white leading-none drop-shadow">
                {headline}
              </p>
              <p className="mt-1.5 text-sm sm:text-base font-medium text-[#f4dfb6] drop-shadow">
                {winnerText} · {formatTermination(termination)}
              </p>
            </div>
          </div>

          {analyzing && (
            <div className="flex items-center justify-between gap-3 bg-[#1e2022]/90 px-4 py-2 text-xs text-[#d6d2c9]">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#579d77]" strokeWidth={1.75} />
                Evaluating moves in real time ({analysis?.analyzedPlies ?? 0}/{analysis?.totalPlies ?? 0})
              </span>
              <span className="font-mono tabular-nums">{progressPct}%</span>
            </div>
          )}
        </div>

        {/* Scrollable match details body (Eval graph + Players/Accuracy + Move Quality + Game Rating) */}
        <div className="relative z-10 flex-1 overflow-y-auto rz-scroll px-4 sm:px-5 py-4 space-y-4">
          {/* Real-time Stockfish Evaluation Graph */}
          <div className="rounded-[12px] border border-white/10 bg-[#1a1c1e]/92 p-3">
            <div className="flex items-center justify-between mb-1.5 text-[11px] text-[#a8a59f]">
              <span>Evaluation advantage</span>
              <span className="font-mono tabular-nums text-[#efece6]">
                {hoveredInfo
                  ? `${Math.ceil(hoveredInfo.ply / 2)}${hoveredInfo.color === 'w' ? '.' : '...'} ${hoveredInfo.san} (${
                      hoveredInfo.mateWhite !== null
                        ? `M${Math.abs(hoveredInfo.mateWhite)}`
                        : `${hoveredInfo.evalCpWhite >= 0 ? '+' : ''}${(hoveredInfo.evalCpWhite / 100).toFixed(1)}`
                    })`
                  : `${analysis?.totalPlies ?? 0} half-moves`}
              </span>
            </div>
            <EvalGraph
              analysis={analysis}
              onHoverPly={setHoveredPly}
              onClickPly={(ply) => {
                onSelectPly?.(ply);
                onClose();
              }}
            />
          </div>

          {/* Players + Real-time Accuracy % */}
          <div className="grid grid-cols-[90px_1fr_1fr] items-center gap-2.5 px-1">
            <span className="text-xs font-medium text-[#a8a59f]">Players</span>
            <PlayerCard slot={white} side="white" won={result === '1-0'} />
            <PlayerCard slot={black} side="black" won={result === '0-1'} />
          </div>

          <div className="grid grid-cols-[90px_1fr_1fr] items-center gap-2.5 px-1">
            <span className="text-xs font-medium text-[#a8a59f]">Accuracy</span>
            <div
              className={`rounded-[10px] py-2.5 text-center font-mono text-lg font-semibold tabular-nums ${
                result === '1-0'
                  ? 'bg-[#efece6] text-[#171819]'
                  : 'bg-[#2a2c2f] text-[#efece6]'
              }`}
            >
              {analysis && analysis.analyzedPlies > 0
                ? `${analysis.white.accuracy.toFixed(1)}%`
                : '—'}
            </div>
            <div
              className={`rounded-[10px] py-2.5 text-center font-mono text-lg font-semibold tabular-nums ${
                result === '0-1'
                  ? 'bg-[#efece6] text-[#171819]'
                  : 'bg-[#2a2c2f] text-[#efece6]'
              }`}
            >
              {analysis && analysis.analyzedPlies > 0
                ? `${analysis.black.accuracy.toFixed(1)}%`
                : '—'}
            </div>
          </div>

          {/* Move Quality Breakdown (real counts, no dummy data) */}
          <div className="rounded-[12px] border border-white/10 bg-[#1a1c1e]/92 divide-y divide-white/8">
            {CLASSIFICATION_ROWS.map((row) => {
              const wCount = analysis ? analysis.white.counts[row.key] : 0;
              const bCount = analysis ? analysis.black.counts[row.key] : 0;
              const Icon = row.icon;
              return (
                <div
                  key={row.key}
                  className="grid grid-cols-[110px_1fr_36px_1fr] items-center px-3.5 py-2 text-sm"
                >
                  <span className="text-xs sm:text-sm text-[#e3dfd7]">{row.label}</span>
                  <span className={`font-mono text-sm font-medium tabular-nums text-center ${row.textColor}`}>
                    {wCount}
                  </span>
                  <span className="flex justify-center">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white ${row.badgeColor}`}
                      aria-hidden="true"
                    >
                      {row.symbol ?? <Icon className="w-3.5 h-3.5" strokeWidth={2} />}
                    </span>
                  </span>
                  <span className={`font-mono text-sm font-medium tabular-nums text-center ${row.textColor}`}>
                    {bCount}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Estimated Game Rating */}
          <div className="grid grid-cols-[90px_1fr_1fr] items-center gap-2.5 px-1 pb-1">
            <span className="text-xs font-medium text-[#a8a59f]">Game Rating</span>
            <div className="rounded-[10px] bg-[#2a2c2f] py-2 text-center font-mono text-base font-semibold tabular-nums text-[#efece6]">
              {analysis && analysis.analyzedPlies > 0 ? analysis.white.gameRating : '—'}
            </div>
            <div className="rounded-[10px] bg-[#2a2c2f] py-2 text-center font-mono text-base font-semibold tabular-nums text-[#efece6]">
              {analysis && analysis.analyzedPlies > 0 ? analysis.black.gameRating : '—'}
            </div>
          </div>
        </div>

        {/* Sticky footer actions */}
        <div className="relative z-10 shrink-0 border-t border-white/10 bg-[#161719]/95 px-4 sm:px-5 py-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartReview}
            className="rz-btn-primary flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 rounded-[10px] py-2.5 px-4 text-sm font-semibold"
          >
            <Play className="w-4 h-4" strokeWidth={1.75} />
            Start Review
          </button>
          <button
            type="button"
            onClick={onPrimaryAction}
            className="rz-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-[10px] py-2.5 px-3.5 text-xs font-medium"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
            {primaryActionLabel}
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            title="Share match"
            aria-label="Share match"
            className="rz-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-[10px] py-2.5 px-3 text-xs font-medium"
          >
            {sharedCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
                Copied
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                Share
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onDownloadPgn}
            title="Download PGN"
            aria-label="Download PGN"
            className="rz-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-[10px] py-2.5 px-3 text-xs font-medium"
          >
            <Download className="w-4 h-4" strokeWidth={1.5} />
            PGN
          </button>
        </div>
      </div>
    </div>
  );
}

function PlayerCard({
  slot,
  side,
  won,
}: {
  slot: PlayerSummaryInfo;
  side: 'white' | 'black';
  won: boolean;
}) {
  return (
    <div
      className={`rounded-[10px] border px-2.5 py-2 text-center ${
        won ? 'border-[#579d77]/70 bg-[#232724]' : 'border-white/10 bg-[#212326]'
      }`}
    >
      <div className="flex items-center justify-center gap-1.5">
        <span
          className={`inline-block h-2.5 w-2.5 rounded-[2px] border border-white/25 ${
            side === 'white' ? 'bg-[#efece6]' : 'bg-[#1f2124]'
          }`}
          aria-hidden="true"
        />
        <span className="truncate text-xs font-medium text-[#efece6]">{slot.name}</span>
      </div>
      {typeof slot.rating === 'number' && (
        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#a8a59f]">
          {slot.rating}
          {typeof slot.ratingDelta === 'number' && slot.ratingDelta !== 0 && (
            <span className={slot.ratingDelta > 0 ? 'text-[#579d77] ml-1' : 'text-[#ea5952] ml-1'}>
              {slot.ratingDelta > 0 ? `+${slot.ratingDelta}` : slot.ratingDelta}
            </span>
          )}
        </p>
      )}
    </div>
  );
}

function EvalGraph({
  analysis,
  onHoverPly,
  onClickPly,
}: {
  analysis: MatchAnalysisResult | null;
  onHoverPly: (ply: number | null) => void;
  onClickPly: (ply: number) => void;
}) {
  const width = 460;
  const height = 74;
  const midY = height / 2;
  const plies = analysis?.plies ?? [];

  if (plies.length === 0) {
    return (
      <div className="flex h-[74px] items-center justify-center rounded-[8px] bg-[#25282c] text-[11px] text-[#838079]">
        Building evaluation curve…
      </div>
    );
  }

  const totalSlots = Math.max(1, analysis?.totalPlies ?? plies.length);
  const points = [
    { x: 0, y: midY },
    ...plies.map((p) => {
      const x = (p.ply / totalSlots) * width;
      // Map winWhite [0..100] -> y [height..0] (White advantage fills bottom upward)
      const y = height - (p.winWhite / 100) * height;
      return { x, y, p };
    }),
  ];

  const lastX = points[points.length - 1].x;
  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const whiteAreaPath = `${linePath} L ${lastX.toFixed(1)} ${height} L 0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-[74px] w-full rounded-[8px] bg-[#222427] overflow-hidden cursor-pointer"
      onMouseLeave={() => onHoverPly(null)}
    >
      <path d={whiteAreaPath} fill="#e6e1d7" fillOpacity="0.88" />
      <line x1={0} y1={midY} x2={width} y2={midY} stroke="#838079" strokeOpacity="0.35" strokeWidth="1" />
      <path d={linePath} fill="none" stroke="#579d77" strokeWidth="1.5" />

      {points.slice(1).map((pt) => {
        if (!('p' in pt) || !pt.p) return null;
        const c = pt.p.classification;
        const dotColor =
          c === 'blunder'
            ? '#ea5952'
            : c === 'miss'
              ? '#eb7968'
              : c === 'mistake'
                ? '#eba244'
                : c === 'great'
                  ? '#6ea8ec'
                  : null;
        return (
          <g key={pt.p.ply}>
            {dotColor && (
              <circle cx={pt.x} cy={pt.y} r="3" fill={dotColor} stroke="#161719" strokeWidth="1" />
            )}
            <rect
              x={Math.max(0, pt.x - width / (totalSlots * 2))}
              y={0}
              width={Math.max(6, width / totalSlots)}
              height={height}
              fill="transparent"
              onMouseEnter={() => onHoverPly(pt.p!.ply)}
              onClick={() => onClickPly(pt.p!.ply)}
            />
          </g>
        );
      })}
    </svg>
  );
}
