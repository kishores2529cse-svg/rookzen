import type { Color, PieceSymbol } from '@rookzen/shared';
import { CapturedPieces } from './CapturedPieces';
import { ClockDisplay } from './ClockDisplay';

interface PlayerBarProps {
  name: string;
  subtitle?: string;
  rating?: number | null;
  ratingDelta?: number | null;
  isBot?: boolean;
  connected?: boolean;
  capturedPieces: PieceSymbol[];
  materialAdvantage: number;
  capturedColor: Color;
  timeMs?: number | null;
  clockActive?: boolean;
  avatarUrl?: string | null;
  onNameClick?: () => void;
}

export function PlayerBar({
  name,
  subtitle,
  rating,
  ratingDelta,
  isBot = false,
  connected = true,
  capturedPieces,
  materialAdvantage,
  capturedColor,
  timeMs = null,
  clockActive = false,
  avatarUrl,
  onNameClick,
}: PlayerBarProps) {
  const initial = (name[0] ?? '?').toUpperCase();

  return (
    <div className="flex items-center justify-between gap-3 py-1.5 min-h-[48px]">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="relative shrink-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt=""
              className="w-8 h-8 rounded-[8px] object-cover border border-line"
            />
          ) : (
            <div
              className="w-8 h-8 rounded-[8px] bg-raised border border-line flex items-center justify-center text-xs font-medium text-ink-2 select-none"
              aria-hidden="true"
            >
              {initial}
            </div>
          )}
          {!isBot && (
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-bg ${
                connected ? 'bg-accent' : 'bg-danger'
              }`}
              title={connected ? 'Online' : 'Disconnected'}
            />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {onNameClick ? (
              <button
                type="button"
                onClick={onNameClick}
                className="text-sm font-medium text-ink hover:text-accent transition-colors truncate max-w-[160px] sm:max-w-[220px]"
              >
                {name}
              </button>
            ) : (
              <span className="text-sm font-medium text-ink truncate max-w-[160px] sm:max-w-[220px]">
                {name}
              </span>
            )}
            {isBot && (
              <span className="rounded-[4px] border border-line bg-raised px-1.5 py-0.5 text-[10px] font-medium text-ink-2 leading-none">
                Bot
              </span>
            )}
            {typeof rating === 'number' && (
              <span className="font-mono text-xs text-ink-3 tabular-nums">
                {rating}
              </span>
            )}
            {typeof ratingDelta === 'number' && ratingDelta !== 0 && (
              <span
                className={`font-mono text-xs tabular-nums ${
                  ratingDelta > 0 ? 'text-accent' : 'text-danger'
                }`}
              >
                {ratingDelta > 0 ? `+${ratingDelta}` : ratingDelta}
              </span>
            )}
            {subtitle && (
              <span className="text-xs text-ink-3">{subtitle}</span>
            )}
          </div>
          <CapturedPieces
            pieces={capturedPieces}
            advantage={materialAdvantage}
            capturedColor={capturedColor}
          />
        </div>
      </div>

      {timeMs !== null && (
        <ClockDisplay timeMs={timeMs} active={clockActive} label={name} />
      )}
    </div>
  );
}
