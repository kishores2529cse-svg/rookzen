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

  useEffect(() => {
    if (atLive && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [movesSan.length, atLive]);

  return (
    <div className="flex flex-col h-full min-h-[120px]">
      <div
        ref={scrollRef}
        className="rz-scroll flex-1 overflow-y-auto px-2 py-2"
        role="region"
        aria-label="Move list"
      >
        {pairs.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-ink-3">
            No moves yet
          </p>
        ) : (
          <ol className="space-y-0.5 font-mono text-[13px] tabular-nums">
            {pairs.map((pair) => {
              const whitePly = pair.number * 2 - 1;
              const blackPly = pair.number * 2;
              return (
                <li
                  key={pair.number}
                  className="grid grid-cols-[28px_1fr_1fr] items-center gap-1"
                >
                  <span className="text-right pr-1 text-[11px] text-ink-3 select-none">
                    {pair.number}.
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectPly(whitePly)}
                    className={[
                      'rounded-[5px] px-2 py-1 text-left transition-colors',
                      viewPly === whitePly
                        ? 'bg-accent-soft text-ink font-medium'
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
                        'rounded-[5px] px-2 py-1 text-left transition-colors',
                        viewPly === blackPly
                          ? 'bg-accent-soft text-ink font-medium'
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

      <div className="flex items-center justify-between gap-1 border-t border-line px-2 py-1.5">
        <button
          type="button"
          onClick={() => onSelectPly(0)}
          disabled={viewPly <= 0}
          aria-label="Go to starting position"
          className="rz-btn-ghost flex-1 flex items-center justify-center rounded-[6px] py-1.5"
        >
          <ChevronFirst className="w-4 h-4" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={() => onSelectPly(Math.max(0, viewPly - 1))}
          disabled={viewPly <= 0}
          aria-label="Previous move"
          className="rz-btn-ghost flex-1 flex items-center justify-center rounded-[6px] py-1.5"
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={() => onSelectPly(Math.min(movesSan.length, viewPly + 1))}
          disabled={viewPly >= movesSan.length}
          aria-label="Next move"
          className="rz-btn-ghost flex-1 flex items-center justify-center rounded-[6px] py-1.5"
        >
          <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={() => onSelectPly(movesSan.length)}
          disabled={viewPly >= movesSan.length}
          aria-label="Jump to latest move"
          className="rz-btn-ghost flex-1 flex items-center justify-center rounded-[6px] py-1.5"
        >
          <ChevronLast className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
