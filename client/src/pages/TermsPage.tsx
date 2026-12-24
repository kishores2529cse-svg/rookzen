import { useEffect } from 'react';

export function TermsPage() {
  useEffect(() => {
    document.title = 'Terms of Service — RookZen';
  }, []);

  return (
    <main className="mx-auto max-w-[720px] px-4 sm:px-6 py-10 space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-ink">
          Terms of service
        </h1>
        <p className="text-xs text-ink-3">Last updated December 2026</p>
      </div>

      <div className="space-y-5 text-sm leading-relaxed text-ink-2">
        <section className="space-y-2">
          <h2 className="text-base font-medium text-ink">Fair play</h2>
          <p>
            Play your own moves in online games against human opponents. Using chess engines, tablebases, or outside assistance during rated or unrated human matches is prohibited.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-medium text-ink">Conduct and chat</h2>
          <p>
            Keep in-game chat friendly. Profanity is filtered automatically, and harassment, spam, or abusive behavior may be reported by other players.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-medium text-ink">Availability and open-source notices</h2>
          <p>
            RookZen is provided as-is. Offline computer play uses Stockfish compiled to WebAssembly, licensed under the GNU General Public License v3.0 (GPLv3).
          </p>
        </section>
      </div>
    </main>
  );
}
