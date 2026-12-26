import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, Link2 } from 'lucide-react';
import { TIME_CONTROLS, type TimeControl } from '@rookzen/shared';
import { HeroAutoBoard } from '../components/chess/HeroAutoBoard';
import { EngineCitadelIcon, OnlineArenaIcon } from '../components/layout/NavIcons';

export function LandingPage() {
  const navigate = useNavigate();
  const [selectedTc, setSelectedTc] = useState<TimeControl['label']>('5+0');

  useEffect(() => {
    document.title = 'RookZen — Play chess online in seconds';
  }, []);

  return (
    <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-7 sm:py-10 lg:py-12">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center rz-enter">
        <div className="lg:col-span-6 space-y-6">
          <h1 className="text-[36px] sm:text-[52px] lg:text-[62px] font-semibold leading-[1.03] tracking-[-0.03em] text-ink">
            Play real chess in under ten seconds
          </h1>
          <p className="text-[16px] sm:text-[18px] leading-[1.55] text-ink-2 max-w-[44ch]">
            No signup wall, no clutter. Jump straight into rated quick match, invite a friend with one link, or challenge Stockfish offline.
          </p>

          <div className="space-y-3.5 pt-1">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Time control">
              {TIME_CONTROLS.map((tc) => (
                <button
                  key={tc.label}
                  type="button"
                  onClick={() => setSelectedTc(tc.label)}
                  className={[
                    'rounded-[8px] px-3 py-1.5 font-mono text-xs tabular-nums border transition-colors',
                    selectedTc === tc.label
                      ? 'bg-raised border-gold/60 text-gold font-medium'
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
                className="rz-btn-primary inline-flex h-13 items-center justify-center gap-2.5 rounded-[11px] px-7 text-[16px] font-semibold"
              >
                Play now
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </button>

              <Link
                to={`/match?tc=${encodeURIComponent(selectedTc)}&tab=invite`}
                className="rz-btn-secondary inline-flex h-12 items-center justify-center gap-2 rounded-[11px] px-5 text-[14px] font-medium"
              >
                <Link2 className="w-4 h-4 text-ink-2" strokeWidth={1.5} />
                Invite a friend
              </Link>
            </div>
          </div>

          <p className="pt-2 text-xs text-ink-3">
            Authoritative server clocks · Glicko-2 ratings per time control · Installable offline PWA
          </p>
        </div>

        <div className="lg:col-span-6 flex flex-col items-center">
          <HeroAutoBoard />
        </div>
      </section>

      <section
        className="mt-14 sm:mt-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-line pt-10"
        aria-label="Ways to play on RookZen"
      >
        <Link
          to={`/match?tc=${encodeURIComponent(selectedTc)}`}
          className="rz-card group p-5 space-y-3 border-t-2 border-t-accent transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] bg-accent-soft text-accent">
            <OnlineArenaIcon className="w-[18px] h-[18px]" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold text-ink group-hover:text-accent transition-colors">
              Quick match
            </h2>
            <p className="text-sm leading-relaxed text-ink-2">
              Instant rated pairing across Bullet, Blitz, Rapid, and Classical with a bot offer if the queue is quiet.
            </p>
          </div>
        </Link>

        <Link
          to={`/match?tc=${encodeURIComponent(selectedTc)}&tab=invite`}
          className="rz-card group p-5 space-y-3 border-t-2 border-t-gold transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] bg-gold-soft text-gold">
            <Link2 className="w-[18px] h-[18px]" strokeWidth={1.6} />
          </div>
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold text-ink group-hover:text-gold transition-colors">
              Play a friend
            </h2>
            <p className="text-sm leading-relaxed text-ink-2">
              Generate one private link, pick White, Black, or Random, and start playing with rematches ready.
            </p>
          </div>
        </Link>

        <Link
          to="/play"
          className="rz-card group p-5 space-y-3 border-t-2 border-t-[#3ea89c] transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#3ea89c]/15 text-[#4dc4b6]">
            <EngineCitadelIcon className="w-[18px] h-[18px]" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold text-ink group-hover:text-[#4dc4b6] transition-colors">
              Vs computer
            </h2>
            <p className="text-sm leading-relaxed text-ink-2">
              Six calibrated Stockfish WASM levels running inside a Web Worker so you can play completely offline.
            </p>
          </div>
        </Link>

        <Link
          to={`/match?tc=${encodeURIComponent(selectedTc)}&tab=invite`}
          className="rz-card group p-5 space-y-3 border-t-2 border-t-[#6da8e0] transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#6da8e0]/15 text-[#7eb8ef]">
            <WinterFlakeIcon className="w-[18px] h-[18px]" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold text-ink group-hover:text-[#7eb8ef] transition-colors">
              Winter Mode
            </h2>
            <p className="text-sm leading-relaxed text-ink-2">
              Toggle layered snowfall in game chat, brush away the snow bank, and roll three snowballs into a snowman.
            </p>
          </div>
        </Link>
      </section>
    </main>
  );
}

function WinterFlakeIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 2.5v15M3.5 6.25l13 7.5M16.5 6.25l-13 7.5M8 4.2 10 6l2-1.8M8 15.8 10 14l2 1.8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
