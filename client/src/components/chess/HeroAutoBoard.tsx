import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Play, RotateCcw } from 'lucide-react';
import { STARTING_FEN, findKingSquare, type Color, type PromotionPiece } from '@rookzen/shared';
import { ChessBoardView, squareToPercent } from './ChessBoardView';
import { playChessSound } from '../../lib/sound';
import { usePrefsStore } from '../../stores/usePrefsStore';

type HeroBadgeType = 'brilliant' | 'good' | 'blunder';

interface PatternMove {
  san: string;
  badge?: HeroBadgeType;
  delayMs?: number;
}

interface CheckmatePattern {
  title: string;
  winner: 'White' | 'Black';
  moves: PatternMove[];
}

const FAMOUS_PATTERNS: readonly CheckmatePattern[] = [
  {
    title: "Légal's Mate",
    winner: 'White',
    moves: [
      { san: 'e4' },
      { san: 'e5' },
      { san: 'Nf3' },
      { san: 'd6', badge: 'good' },
      { san: 'Bc4' },
      { san: 'Bg4' },
      { san: 'Nc3' },
      { san: 'g6', badge: 'blunder', delayMs: 950 },
      { san: 'Nxe5', badge: 'brilliant', delayMs: 1100 },
      { san: 'Bxd1', badge: 'blunder', delayMs: 950 },
      { san: 'Bxf7+', badge: 'good', delayMs: 950 },
      { san: 'Ke7' },
      { san: 'Nd5#', badge: 'brilliant', delayMs: 2200 },
    ],
  },
  {
    title: 'Caro-Kann Smothered Mate',
    winner: 'White',
    moves: [
      { san: 'e4' },
      { san: 'c6' },
      { san: 'd4' },
      { san: 'd5' },
      { san: 'Nc3' },
      { san: 'dxe4' },
      { san: 'Nxe4', badge: 'good' },
      { san: 'Nd7' },
      { san: 'Qe2', badge: 'good', delayMs: 950 },
      { san: 'Ngf6', badge: 'blunder', delayMs: 1000 },
      { san: 'Nd6#', badge: 'brilliant', delayMs: 2200 },
    ],
  },
  {
    title: 'Blackburne Shilling Mate',
    winner: 'Black',
    moves: [
      { san: 'e4' },
      { san: 'e5' },
      { san: 'Nf3' },
      { san: 'Nc6' },
      { san: 'Bc4' },
      { san: 'Nd4' },
      { san: 'Nxe5', badge: 'blunder', delayMs: 950 },
      { san: 'Qg5', badge: 'brilliant', delayMs: 1000 },
      { san: 'Nxf7' },
      { san: 'Qxg2', badge: 'good' },
      { san: 'Rf1' },
      { san: 'Qxe4+' },
      { san: 'Be2' },
      { san: 'Nf3#', badge: 'brilliant', delayMs: 2200 },
    ],
  },
];

// Precomputed radial burst offsets (transform + opacity only)
const BURST_PARTICLES = Array.from({ length: 12 }, (_, idx) => {
  const angle = (idx / 12) * Math.PI * 2;
  const dist = idx % 2 === 0 ? 34 : 24;
  return {
    id: idx,
    dx: Math.round(Math.cos(angle) * dist),
    dy: Math.round(Math.sin(angle) * dist),
    gold: idx % 2 === 0,
  };
});

export function HeroAutoBoard() {
  const soundEnabled = usePrefsStore((s) => s.soundEnabled);
  const showCoordinates = usePrefsStore((s) => s.showCoordinates);

  const chessRef = useRef(new Chess());
  const [fen, setFen] = useState<string>(STARTING_FEN);
  const [lastMove, setLastMove] = useState<{
    from: string;
    to: string;
    captured: boolean;
  } | null>(null);
  const [activeBadge, setActiveBadge] = useState<{
    square: string;
    type: HeroBadgeType;
    key: number;
  } | null>(null);
  const [patternIdx, setPatternIdx] = useState<number>(0);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [userTookOver, setUserTookOver] = useState<boolean>(false);
  const [tabHidden, setTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  // Sync visibility and reduced-motion preference
  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMotionChange = () => setReducedMotion(Boolean(mq?.matches));
    mq?.addEventListener('change', onMotionChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      mq?.removeEventListener('change', onMotionChange);
    };
  }, []);

  const currentPattern = FAMOUS_PATTERNS[patternIdx];

  // Auto-play famous checkmate patterns loop (pauses when hidden or when visitor takes over)
  useEffect(() => {
    if (userTookOver || tabHidden) return;

    const pattern = FAMOUS_PATTERNS[patternIdx];
    const isFinished = stepIdx >= pattern.moves.length;
    const prevMove = stepIdx > 0 ? pattern.moves[stepIdx - 1] : null;

    const waitMs = isFinished
      ? 2300
      : stepIdx === 0
        ? 650
        : prevMove?.delayMs ?? (reducedMotion ? 950 : 760);

    const timer = window.setTimeout(() => {
      if (isFinished) {
        const nextIdx = (patternIdx + 1) % FAMOUS_PATTERNS.length;
        chessRef.current.reset();
        setFen(STARTING_FEN);
        setLastMove(null);
        setActiveBadge(null);
        setPatternIdx(nextIdx);
        setStepIdx(0);
        return;
      }

      const spec = pattern.moves[stepIdx];
      try {
        const applied = chessRef.current.move(spec.san);
        if (!applied) return;
        setFen(chessRef.current.fen());
        setLastMove({
          from: applied.from,
          to: applied.to,
          captured: Boolean(applied.captured) || applied.isEnPassant(),
        });
        if (spec.badge) {
          setActiveBadge({
            square: applied.to,
            type: spec.badge,
            key: Date.now() + stepIdx,
          });
        } else {
          setActiveBadge(null);
        }
        setStepIdx((s) => s + 1);
      } catch {
        chessRef.current.reset();
        setFen(STARTING_FEN);
        setStepIdx(0);
      }
    }, waitMs);

    return () => window.clearTimeout(timer);
  }, [userTookOver, tabHidden, patternIdx, stepIdx, reducedMotion]);

  const handleVisitorMove = useCallback(
    (move: { from: string; to: string; promotion?: PromotionPiece }): boolean => {
      try {
        const applied = chessRef.current.move({
          from: move.from,
          to: move.to,
          promotion: move.promotion,
        });
        if (!applied) return false;
        setUserTookOver(true);
        setActiveBadge(null);
        setFen(chessRef.current.fen());
        setLastMove({
          from: applied.from,
          to: applied.to,
          captured: Boolean(applied.captured) || applied.isEnPassant(),
        });

        if (chessRef.current.isCheckmate()) playChessSound('win', soundEnabled);
        else if (chessRef.current.isGameOver()) playChessSound('gameEnd', soundEnabled);
        else if (chessRef.current.inCheck()) playChessSound('check', soundEnabled);
        else if (applied.captured || applied.isEnPassant()) playChessSound('capture', soundEnabled);
        else if (applied.isKingsideCastle() || applied.isQueensideCastle())
          playChessSound('castle', soundEnabled);
        else playChessSound('move', soundEnabled);

        return true;
      } catch {
        return false;
      }
    },
    [soundEnabled],
  );

  const resumeShowcase = () => {
    chessRef.current.reset();
    setFen(STARTING_FEN);
    setLastMove(null);
    setActiveBadge(null);
    setUserTookOver(false);
    setStepIdx(0);
  };

  const resetFreePlay = () => {
    chessRef.current.reset();
    setFen(STARTING_FEN);
    setLastMove(null);
    setActiveBadge(null);
  };

  const mateState = useMemo(() => {
    const c = new Chess(fen);
    if (!c.isCheckmate()) return null;
    const loser: Color = c.turn();
    const winner: Color = loser === 'w' ? 'b' : 'w';
    const loserSq = findKingSquare(c, loser);
    const winnerSq = findKingSquare(c, winner);
    return {
      winnerLabel: winner === 'w' ? 'White' : 'Black',
      loserCoords: loserSq ? squareToPercent(loserSq, 'white') : null,
      winnerCoords: winnerSq ? squareToPercent(winnerSq, 'white') : null,
    };
  }, [fen]);

  const trailCoords = useMemo(() => {
    if (!lastMove || reducedMotion) return null;
    const from = squareToPercent(lastMove.from, 'white');
    const to = squareToPercent(lastMove.to, 'white');
    return { from, to, key: `${lastMove.from}-${lastMove.to}-${fen}` };
  }, [lastMove, reducedMotion, fen]);

  const badgeCoords = useMemo(() => {
    if (!activeBadge) return null;
    return squareToPercent(activeBadge.square, 'white');
  }, [activeBadge]);

  return (
    <div
      className={`w-full max-w-[472px] ${tabHidden ? 'rz-tab-hidden' : ''}`}
      onPointerDown={() => {
        if (!userTookOver) {
          // Pause showcase immediately if visitor starts clicking/dragging a piece
          setUserTookOver(true);
        }
      }}
    >
      <div className="relative">
        <ChessBoardView
          fen={fen}
          orientation="white"
          playableColor="both"
          lastMove={lastMove}
          showCoordinates={showCoordinates}
          premovesEnabled={false}
          onMove={handleVisitorMove}
          animationDurationMs={userTookOver ? 170 : 260}
          boardId="hero-preview-board"
        />

        {/* Light motion trail between from -> to squares */}
        {trailCoords && (
          <svg
            key={trailCoords.key}
            viewBox="0 0 100 100"
            aria-hidden="true"
            className="rz-anim-trail pointer-events-none absolute inset-0 z-[13] h-full w-full"
          >
            <defs>
              <linearGradient
                id="rz-trail-grad"
                x1={`${trailCoords.from.x}%`}
                y1={`${trailCoords.from.y}%`}
                x2={`${trailCoords.to.x}%`}
                y2={`${trailCoords.to.y}%`}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#e8b84b" stopOpacity="0" />
                <stop offset="55%" stopColor="#e8b84b" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#18b978" stopOpacity="0.72" />
              </linearGradient>
            </defs>
            <line
              x1={trailCoords.from.x}
              y1={trailCoords.from.y}
              x2={trailCoords.to.x}
              y2={trailCoords.to.y}
              stroke="url(#rz-trail-grad)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Original animated move badges (Brilliant, Good, Blunder) */}
        {activeBadge && badgeCoords && (
          <div
            key={activeBadge.key}
            aria-hidden="true"
            style={{
              left: `${Math.min(91, badgeCoords.x + 2.6)}%`,
              top: `${Math.max(4, badgeCoords.y - 5.2)}%`,
            }}
            className="rz-anim-badge pointer-events-none absolute z-[15] -translate-x-1/2 -translate-y-1/2"
          >
            <OriginalMoveBadge type={activeBadge.type} />
          </div>
        )}

        {/* Checkmate effects: glow on losing king, crown on winner, short particle burst */}
        {mateState && (
          <div className="pointer-events-none absolute inset-0 z-[16]" aria-hidden="true">
            {mateState.loserCoords && (
              <div
                style={{
                  left: `${mateState.loserCoords.x}%`,
                  top: `${mateState.loserCoords.y}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-[13%] h-[13%] flex items-center justify-center"
              >
                <span className="rz-anim-king-glow absolute inset-0 rounded-full bg-[#e05d53]/45 ring-2 ring-[#e05d53]" />
                {!reducedMotion &&
                  BURST_PARTICLES.map((p) => (
                    <BurstParticle key={p.id} dx={p.dx} dy={p.dy} gold={p.gold} />
                  ))}
              </div>
            )}

            {mateState.winnerCoords && (
              <div
                style={{
                  left: `${mateState.winnerCoords.x}%`,
                  top: `${Math.max(6, mateState.winnerCoords.y - 5.6)}%`,
                }}
                className="rz-anim-crown absolute -translate-x-1/2 -translate-y-1/2"
              >
                <OriginalCrownBadge />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Caption & takeover controls */}
      <div className="mt-3 flex items-center justify-between gap-2 px-0.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-block h-2 w-2 rounded-full shrink-0 ${
              userTookOver ? 'bg-gold' : 'bg-accent'
            }`}
            aria-hidden="true"
          />
          <span className="truncate text-ink-2">
            {mateState
              ? `Checkmate — ${mateState.winnerLabel} wins`
              : userTookOver
                ? 'Your board — play any legal move'
                : `${currentPattern.title} — move any piece to take over`}
          </span>
        </div>

        {userTookOver && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={resetFreePlay}
              className="inline-flex items-center gap-1 text-ink-2 hover:text-ink transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
              Reset
            </button>
            <button
              type="button"
              onClick={resumeShowcase}
              className="inline-flex items-center gap-1 text-accent hover:underline"
            >
              <Play className="w-3 h-3" strokeWidth={1.75} />
              Showcase
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function BurstParticle({ dx, dy, gold }: { dx: number; dy: number; gold: boolean }) {
  const [launched, setLaunched] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setLaunched(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  return (
    <span
      style={{
        transform: launched
          ? `translate3d(${dx}px, ${dy}px, 0) scale(0.35)`
          : 'translate3d(0, 0, 0) scale(1)',
        opacity: launched ? 0 : 1,
        transition: 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 560ms ease-out',
      }}
      className={`absolute h-2 w-2 rounded-full ${gold ? 'bg-gold' : 'bg-accent'}`}
    />
  );
}

function OriginalMoveBadge({ type }: { type: HeroBadgeType }) {
  if (type === 'brilliant') {
    return (
      <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] rotate-45 bg-accent shadow-lg border border-white/25">
        <svg viewBox="0 0 16 16" className="w-4 h-4 -rotate-45 text-accent-ink" fill="currentColor">
          <path d="M8 1.5 9.8 6.2 14.5 8 9.8 9.8 8 14.5 6.2 9.8 1.5 8l4.7-1.8L8 1.5Z" />
        </svg>
      </span>
    );
  }
  if (type === 'good') {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-[7px] bg-[#2a5440] text-[#7df0b9] shadow-md border border-accent/60">
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="m3.5 8.5 3 3 6-6.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  return (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-[7px] bg-[#8f2d27] text-[#ffd7cf] shadow-md border border-[#e05d53]/70">
      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M5 3.5 4.4 9.5M11 3.5l-.6 6M4.4 12.4h.1M10.4 12.4h.1" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function OriginalCrownBadge() {
  return (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#1a1c1e]/92 border border-gold/80 shadow-lg">
      <svg viewBox="0 0 20 20" className="w-5 h-5 text-gold" fill="currentColor">
        <path d="M3 14.5 4.5 7l3.7 3.2L10 5l1.8 5.2L15.5 7l1.5 7.5H3Zm1 1.5h12v1.5H4V16Z" />
      </svg>
    </span>
  );
}
