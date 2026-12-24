import { LOW_TIME_THRESHOLD_MS, formatClock } from '@rookzen/shared';

interface ClockDisplayProps {
  timeMs: number;
  active: boolean;
  label?: string;
}

export function ClockDisplay({ timeMs, active, label }: ClockDisplayProps) {
  const isLow = timeMs <= LOW_TIME_THRESHOLD_MS && timeMs > 0;
  const isFlagged = timeMs <= 0;

  return (
    <div
      role="timer"
      aria-label={label ? `${label} clock ${formatClock(timeMs)}` : formatClock(timeMs)}
      aria-live="off"
      className={[
        'relative flex items-center justify-center rounded-[8px] px-3 py-1.5 min-w-[82px] sm:min-w-[92px] font-mono text-[17px] sm:text-[19px] font-medium tabular-nums tracking-[-0.01em] border transition-colors',
        isFlagged
          ? 'bg-danger-soft border-danger/40 text-danger'
          : isLow && active
            ? 'bg-danger-soft border-danger/40 text-danger'
            : active
              ? 'bg-raised border-line-strong text-ink'
              : 'bg-deep border-line text-ink-3',
      ].join(' ')}
    >
      {active && !isFlagged && (
        <span
          className={`absolute bottom-0 left-2 right-2 h-[2px] rounded-full ${
            isLow ? 'bg-danger' : 'bg-accent'
          }`}
          aria-hidden="true"
        />
      )}
      {formatClock(timeMs)}
    </div>
  );
}
