import { useEffect } from 'react';

export function PrivacyPage() {
  useEffect(() => {
    document.title = 'Privacy Policy — RookZen';
  }, []);

  return (
    <main className="mx-auto max-w-[720px] px-4 sm:px-6 py-10 space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-ink">
          Privacy policy
        </h1>
        <p className="text-xs text-ink-3">Last updated December 2026</p>
      </div>

      <div className="space-y-5 text-sm leading-relaxed text-ink-2">
        <section className="space-y-2">
          <h2 className="text-base font-medium text-ink">What we store</h2>
          <p>
            When you play as a guest, RookZen creates a random handle and stores a session cookie so you can reconnect to active games and keep your match history. No email address or password is required.
          </p>
          <p>
            If you choose to upgrade your guest account with Google Sign-In, we store your Google account ID, email address, display name, and avatar URL to keep your games and Glicko-2 ratings linked to your account. Your email address is never shown on your public profile.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-medium text-ink">Game data and chat</h2>
          <p>
            Moves, game clocks, results, and in-game chat messages are stored in MongoDB so games survive restarts and can be exported as PGN. Chat messages submitted with reports may be reviewed to keep games respectful.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-medium text-ink">Cookies and offline caching</h2>
          <p>
            RookZen uses a single essential httpOnly authentication cookie to keep you signed in. Our service worker caches only static app assets and the Stockfish engine for offline play and never caches private API responses or user data.
          </p>
        </section>
      </div>
    </main>
  );
}
