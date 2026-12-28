import { useEffect, useRef } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from 'lucide-react';
import { buildMovePairs } from '@rookzen/shared';

interface MoveListProps {
  movesSan: string[];
  /** Currently viewed ply (0 = start, movesSan.length = live) */
  viewPly: number;
  onSelectPly: (ply: number) => void;
}

export function MoveList({ movesSan, viewPly, onSelectPly }: MoveListProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pairs = buildMovePairs(movesSan);
  const atLive = viewPly >= movesSan.length;
  const canGoBack = viewPly > 0;
  const canGoForward = viewPly < movesSan.length;

  useEffect(() => {
    if (atLive && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [movesSan.length, atLive]);

  const navBtnClass =
    'flex-1 h-9 inline-flex items-center justify-center rounded-[8px] border border-gold/45 bg-gold-soft text-gold transition-all duration-150 hover:border-gold/75 hover:bg-gold/25 active:scale-[0.97] disabled:bg-deep/80 disabled:border-gold/25 disabled:text-gold/50 disabled:cursor-not-allowed';

  const stepBtnClass =
    'flex-1 h-9 inline-flex items-center justify-center rounded-[8px] border border-gold/60 bg-gold-soft text-gold transition-all duration-150 hover:border-gold hover:bg-gold/25 active:scale-[0.97] disabled:bg-deep/80 disabled:border-gold/30 disabled:text-gold/60 disabled:cursor-not-allowed';

  return (
    <div className="flex flex-col h-full min-h-[140px]">
      <div className="flex items-center justify-between border-b border-line px-3.5 py-2 text-[11px] text-ink-3">
        <span className="font-medium uppercase tracking-wider text-ink-2">Moves</span>
        <span className="font-mono tabular-nums">
          {movesSan.length === 0
            ? 'Start'
            : atLive
              ? `${movesSan.length} ${movesSan.length === 1 ? 'ply' : 'plies'} · Live`
              : `Ply ${viewPly} / ${movesSan.length}`}
        </span>
      </div>

      <div
        ref={scrollRef}
        className="rz-scroll flex-1 overflow-y-auto px-2.5 py-2"
        role="region"
        aria-label="Move list"
      >
        {pairs.length === 0 ? (
          <div className="flex h-full min-h-[108px] flex-col items-center justify-center gap-1 px-3 text-center">
            <p className="text-xs font-medium text-ink-2">No moves yet</p>
            <p className="text-[11px] text-ink-3">Play a move on the board to begin</p>
          </div>
        ) : (
          <ol className="space-y-1 font-mono text-[13px] tabular-nums">
            {pairs.map((pair) => {
              const whitePly = pair.number * 2 - 1;
              const blackPly = pair.number * 2;
              return (
                <li
                  key={pair.number}
                  className="grid grid-cols-[30px_1fr_1fr] items-center gap-1 rounded-[6px] even:bg-deep/35 px-0.5 py-0.5"
                >
                  <span className="text-right pr-1.5 text-[11px] text-ink-3 select-none">
                    {pair.number}.
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectPly(whitePly)}
                    className={[
                      'rounded-[6px] px-2.5 py-1 text-left transition-colors',
                      viewPly === whitePly
                        ? 'bg-gold-soft text-ink font-semibold ring-1 ring-gold/45'
                        : 'text-ink-2 hover:bg-raised hover:text-ink',
                    ].join(' ')}
                  >
                    {pair.white}
                  </button>
                  {pair.black ? (
                    <button
                      type="button"
                      onClick={() => onSelectPly(blackPly)}
                      className={[
                        'rounded-[6px] px-2.5 py-1 text-left transition-colors',
                        viewPly === blackPly
                          ? 'bg-gold-soft text-ink font-semibold ring-1 ring-gold/45'
                          : 'text-ink-2 hover:bg-raised hover:text-ink',
                      ].join(' ')}
                    >
                      {pair.black}
                    </button>
                  ) : (
                    <span />
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="flex items-center justify-between gap-1.5 border-t border-line bg-card/90 px-3 py-2.5">
        <button
          type="button"
          onClick={() => onSelectPly(0)}
          disabled={!canGoBack}
          title="First position (Up arrow)"
          aria-label="Go to starting position"
          className={navBtnClass}
        >
          <ChevronFirst className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </button>
        <button
          type="button"
          onClick={() => onSelectPly(Math.max(0, viewPly - 1))}
          disabled={!canGoBack}
          title="Previous move (Left arrow)"
          aria-label="Previous move"
          className={stepBtnClass}
        >
          <ChevronLeft className="w-[18px] h-[18px]" strokeWidth={2.25} />
        </button>
        <button
          type="button"
          onClick={() => onSelectPly(Math.min(movesSan.length, viewPly + 1))}
          disabled={!canGoForward}
          title="Next move (Right arrow)"
          aria-label="Next move"
          className={stepBtnClass}
        >
          <ChevronRight className="w-[18px] h-[18px]" strokeWidth={2.25} />
        </button>
        <button
          type="button"
          onClick={() => onSelectPly(movesSan.length)}
          disabled={!canGoForward}
          title="Latest move (Down arrow)"
          aria-label="Jump to latest move"
          className={navBtnClass}
        >
          <ChevronLast className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </button>
      </div>
    </div>
  );
}
