import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, X } from 'lucide-react';

export function UpdateToast() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!offlineReady && !needRefresh) return null;

  const close = () => {
    setOfflineReady(false);
    setNeedRefresh(false);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 w-[calc(100%-32px)] max-w-[330px] rz-card p-3.5 shadow-xl flex items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink leading-tight">
          {needRefresh ? 'Update available' : 'Ready for offline play'}
        </p>
        <p className="text-xs text-ink-3">
          {needRefresh
            ? 'Reload to apply the latest version of RookZen.'
            : 'You can play against Stockfish without internet.'}
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {needRefresh && (
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="rz-btn-primary inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1.5 text-xs font-medium"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
            Reload
          </button>
        )}
        <button
          type="button"
          onClick={close}
          aria-label="Close notification"
          className="rz-btn-ghost rounded-[6px] p-1.5"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
