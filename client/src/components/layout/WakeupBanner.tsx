import { useEffect, useState } from 'react';
import { RefreshCw, Server } from 'lucide-react';
import { subscribeWakeup, triggerWakeupRetry } from '../../lib/api';

export function WakeupBanner() {
  const [state, setState] = useState({ waking: false, attempt: 0, failed: false });

  useEffect(() => subscribeWakeup(setState), []);

  if (!state.waking) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-[420px] rz-card px-4 py-3 shadow-xl flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Server className="w-4 h-4 text-warn shrink-0" strokeWidth={1.5} />
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink leading-tight">
            {state.failed ? 'Server is still waking up' : 'Waking up the server'}
          </p>
          <p className="text-xs text-ink-3 truncate">
            {state.failed
              ? 'Check your connection or retry in a moment.'
              : 'Free hosting can take 20–40 seconds on first visit.'}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={triggerWakeupRetry}
        className="rz-btn-secondary shrink-0 inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${!state.failed ? 'animate-spin' : ''}`} strokeWidth={1.5} />
        Retry
      </button>
    </div>
  );
}
