import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { readStorage, writeStorage } from '../../lib/storage';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(() =>
    readStorage<boolean>('rookzen:install_dismissed', false),
  );

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!deferred || dismissed) return null;

  const handleInstall = async () => {
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferred(null);
    } else {
      setDismissed(true);
      writeStorage('rookzen:install_dismissed', true);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    writeStorage('rookzen:install_dismissed', true);
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[calc(100%-32px)] max-w-[320px] rz-card p-3.5 shadow-xl flex items-center gap-3">
      <div className="w-9 h-9 rounded-[8px] bg-accent-soft flex items-center justify-center shrink-0">
        <Download className="w-4 h-4 text-accent" strokeWidth={1.5} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink leading-tight">Install RookZen</p>
        <p className="text-xs text-ink-3">Play vs Computer offline anytime.</p>
      </div>
      <button
        type="button"
        onClick={() => void handleInstall()}
        className="rz-btn-primary rounded-[7px] px-2.5 py-1.5 text-xs font-medium shrink-0"
      >
        Install
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install prompt"
        className="rz-btn-ghost rounded-[6px] p-1 shrink-0"
      >
        <X className="w-3.5 h-3.5" strokeWidth={1.5} />
      </button>
    </div>
  );
}
