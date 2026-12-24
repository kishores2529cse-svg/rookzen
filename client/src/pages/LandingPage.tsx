import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Chess } from 'chess.js';
import { ArrowRight, Cpu, Link2, RotateCcw } from 'lucide-react';
import { TIME_CONTROLS, type PromotionPiece, type TimeControl } from '@rookzen/shared';
import { ChessBoardView } from '../components/chess/ChessBoardView';
import { playChessSound } from '../lib/sound';
import { usePrefsStore } from '../stores/usePrefsStore';

export function LandingPage() {
  const navigate = useNavigate();
  const soundEnabled = usePrefsStore((s) => s.soundEnabled);
  const showCoordinates = usePrefsStore((s) => s.showCoordinates);

  // Real playable wooden board directly on the hero so a visitor can touch pieces immediately
  const [chess] = useState(() => new Chess());
  const [fen, setFen] = useState(chess.fen());
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [selectedTc, setSelectedTc] = useState<TimeControl['label']>('5+0');

  useEffect(() => {
    document.title = 'RookZen — Play chess online in seconds';
  }, []);

  const handleMove = useCallback(
    (move: { from: string; to: string; promotion?: PromotionPiece }) => {
      try {
        const applied = chess.move({
          from: move.from,
          to: move.to,
          promotion: move.promotion,
        });
        if (!applied) return false;
        setFen(chess.fen());
        setLastMove({ from: applied.from, to: applied.to });
        if (chess.isGameOver()) playChessSound('gameEnd', soundEnabled);
        else if (chess.inCheck()) playChessSound('check', soundEnabled);
        else if (applied.captured || applied.isEnPassant()) playChessSound('capture', soundEnabled);
        else if (applied.isKingsideCastle() || applied.isQueensideCastle())
          playChessSound('castle', soundEnabled);
        else playChessSound('move', soundEnabled);
        return true;
      } catch {
        return false;
      }
    },
    [chess, soundEnabled],
  );

  const resetBoard = () => {
    chess.reset();
    setFen(chess.fen());
    setLastMove(null);
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-8 sm:py-12 lg:py-16">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center rz-enter">
        <div className="lg:col-span-6 space-y-6">
          <h1 className="text-[38px] sm:text-[52px] lg:text-[60px] font-medium leading-[1.04] tracking-[-0.03em] text-ink">
            A calm board ready when you are
          </h1>
          <p className="text-[17px] sm:text-[18px] leading-[1.55] text-ink-2 max-w-[44ch]">
            Start a real-time chess game in under ten seconds with no signup. Share one link with a friend, jump into rated quick match, or play Stockfish offline.
          </p>

          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Time control">
              {TIME_CONTROLS.map((tc) => (
                <button
                  key={tc.label}
                  type="button"
                  onClick={() => setSelectedTc(tc.label)}
                  className={[
                    'rounded-[8px] px-3 py-1.5 font-mono text-xs tabular-nums border transition-colors',
                    selectedTc === tc.label
                      ? 'bg-raised border-line-strong text-ink font-medium'
                      : 'bg-card border-line text-ink-2 hover:text-ink hover:border-line-strong',
                  ].join(' ')}
                >
                  {tc.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigate(`/match?tc=${encodeURIComponent(selectedTc)}&autostart=1`)}
                className="rz-btn-primary inline-flex h-12 items-center justify-center gap-2 rounded-[10px] px-6 text-[15px] font-medium"
              >
                Play now
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
              </button>

              <Link
                to={`/match?tc=${encodeURIComponent(selectedTc)}&tab=invite`}
                className="rz-btn-secondary inline-flex h-12 items-center justify-center gap-2 rounded-[10px] px-5 text-[15px] font-medium"
              >
                <Link2 className="w-4 h-4" strokeWidth={1.5} />
                Invite a friend
              </Link>
            </div>
          </div>

          <div className="pt-4 border-t border-line flex flex-wrap items-center gap-6 text-sm text-ink-2">
            <Link
              to="/play"
              className="inline-flex items-center gap-2 hover:text-ink transition-colors"
            >
              <Cpu className="w-4 h-4 text-ink-3" strokeWidth={1.5} />
              Play vs computer offline
            </Link>
            <span className="text-ink-3">No account required</span>
          </div>
        </div>

        <div className="lg:col-span-6 flex flex-col items-center">
          <div className="w-full max-w-[460px]">
            <ChessBoardView
              fen={fen}
              orientation="white"
              playableColor="both"
              lastMove={lastMove}
              showCoordinates={showCoordinates}
              premovesEnabled={false}
              onMove={handleMove}
              boardId="hero-preview-board"
            />
            <div className="mt-2.5 flex items-center justify-between text-xs text-ink-3 px-0.5">
              <span>
                {chess.isCheckmate()
                  ? 'Checkmate'
                  : chess.isDraw()
                    ? 'Draw'
                    : `${chess.turn() === 'w' ? 'White' : 'Black'} to move — try a move`}
              </span>
              {chess.history().length > 0 && (
                <button
                  type="button"
                  onClick={resetBoard}
                  className="inline-flex items-center gap-1 text-ink-2 hover:text-ink transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="mt-16 sm:mt-24 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-line pt-10">
        <div className="rz-card p-5 space-y-2">
          <h2 className="text-[15px] font-medium text-ink">One-link invites</h2>
          <p className="text-sm leading-relaxed text-ink-2">
            Pick a time control and send a single link. Both players join immediately as guests with persistent moves and rematch support.
          </p>
        </div>
        <div className="rz-card p-5 space-y-2">
          <h2 className="text-[15px] font-medium text-ink">Authoritative clocks and ratings</h2>
          <p className="text-sm leading-relaxed text-ink-2">
            Every move and millisecond is verified on the server, saved so games survive restarts, and scored with Glicko-2 per time category.
          </p>
        </div>
        <div className="rz-card p-5 space-y-2">
          <h2 className="text-[15px] font-medium text-ink">Works offline on any screen</h2>
          <p className="text-sm leading-relaxed text-ink-2">
            Install RookZen as a lightweight app and play six levels of single-threaded Stockfish directly in your browser without a connection.
          </p>
        </div>
      </section>
    </main>
  );
}
