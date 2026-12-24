import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Bot, Link2, Loader2, Play, X } from 'lucide-react';
import { TIME_CONTROLS, type GameSnapshot, type TimeControl } from '@rookzen/shared';
import { useAuthStore } from '../stores/useAuthStore';
import { apiFetch } from '../lib/api';
import { getAuthedSocket } from '../lib/socket';

export function QuickMatchPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, ensureGuestSession } = useAuthStore();

  const initialTcParam = searchParams.get('tc') as TimeControl['label'] | null;
  const initialTab = searchParams.get('tab') === 'invite' ? 'invite' : 'quick';

  const [tab, setTab] = useState<'quick' | 'invite'>(initialTab);
  const [selectedTc, setSelectedTc] = useState<TimeControl['label']>(
    TIME_CONTROLS.some((t) => t.label === initialTcParam) ? initialTcParam! : '5+0',
  );
  const [colorPref, setColorPref] = useState<'random' | 'white' | 'black'>('random');
  const [inviteRated, setInviteRated] = useState(false);

  const [searching, setSearching] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [range, setRange] = useState(150);
  const [botOffer, setBotOffer] = useState<{
    timeControlLabel: TimeControl['label'];
    botLevel: number;
    botName: string;
    approxRating: number;
  } | null>(null);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Play Online — RookZen';
  }, []);

  useEffect(() => {
    let cleanup: (() => void) | null = null;
    if (!searching) return;

    let cancelled = false;

    const startSearch = async () => {
      try {
        setError(null);
        await ensureGuestSession();
        const sock = await getAuthedSocket();
        if (cancelled) return;

        const onWaiting = (data: { elapsedMs: number; range: number }) => {
          setElapsedMs(data.elapsedMs);
          setRange(data.range);
        };
        const onBotOffer = (offer: NonNullable<typeof botOffer>) => {
          setBotOffer(offer);
        };
        const onMatched = (data: { publicId: string }) => {
          setSearching(false);
          navigate(`/game/${data.publicId}`);
        };

        sock.on('queue:waiting', onWaiting);
        sock.on('queue:bot_offer', onBotOffer);
        sock.on('queue:matched', onMatched);

        sock.emit('queue:join', { timeControlLabel: selectedTc });

        cleanup = () => {
          sock.off('queue:waiting', onWaiting);
          sock.off('queue:bot_offer', onBotOffer);
          sock.off('queue:matched', onMatched);
          sock.emit('queue:leave', {});
        };
      } catch (err) {
        if (!cancelled) {
          setSearching(false);
          setError(err instanceof Error ? err.message : 'Unable to connect to matchmaking');
        }
      }
    };

    void startSearch();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [searching, selectedTc, ensureGuestSession, navigate]);

  // Smooth local timer tick while waiting
  useEffect(() => {
    if (!searching) return;
    const id = window.setInterval(() => {
      setElapsedMs((prev) => prev + 1000);
    }, 1000);
    return () => window.clearInterval(id);
  }, [searching]);

  // Autostart quick match when clicking "Play now" from landing page
  useEffect(() => {
    if (searchParams.get('autostart') === '1' && !searching && tab === 'quick') {
      setSearching(true);
    }
    // Only on initial load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAcceptBotOffer = async () => {
    try {
      const sock = await getAuthedSocket();
      sock.emit('queue:accept_bot', {
        timeControlLabel: botOffer?.timeControlLabel ?? selectedTc,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start bot game');
    }
  };

  const handleCreateInvite = async () => {
    setCreatingInvite(true);
    setError(null);
    try {
      await ensureGuestSession();
      const res = await apiFetch<{ game: GameSnapshot }>('/api/games', {
        method: 'POST',
        body: JSON.stringify({
          timeControlLabel: selectedTc,
          colorPref,
          mode: 'invite',
          rated: inviteRated,
        }),
      });
      navigate(`/game/${res.game.publicId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create invite link');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCancelSearch = () => {
    setSearching(false);
    setBotOffer(null);
    setElapsedMs(0);
  };

  const selectedTcObj = TIME_CONTROLS.find((t) => t.label === selectedTc) ?? TIME_CONTROLS[2];
  const myCategoryRating = user?.ratings?.[selectedTcObj.category]?.rating ?? 1500;

  return (
    <main className="mx-auto max-w-[680px] px-4 sm:px-6 py-8 sm:py-12">
      <div className="space-y-6 rz-enter">
        <div className="space-y-1.5">
          <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] text-ink">
            Play online
          </h1>
          <p className="text-sm text-ink-2">
            Pick a time control for a rated quick match or create a private invite link for a friend.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-[10px] bg-deep p-1 border border-line">
          <button
            type="button"
            onClick={() => {
              handleCancelSearch();
              setTab('quick');
            }}
            className={[
              'inline-flex items-center justify-center gap-2 rounded-[7px] py-2 text-sm font-medium transition-colors',
              tab === 'quick' ? 'bg-raised text-ink' : 'text-ink-3 hover:text-ink-2',
            ].join(' ')}
          >
            <Play className="w-4 h-4" strokeWidth={1.5} />
            Quick match
          </button>
          <button
            type="button"
            onClick={() => {
              handleCancelSearch();
              setTab('invite');
            }}
            className={[
              'inline-flex items-center justify-center gap-2 rounded-[7px] py-2 text-sm font-medium transition-colors',
              tab === 'invite' ? 'bg-raised text-ink' : 'text-ink-3 hover:text-ink-2',
            ].join(' ')}
          >
            <Link2 className="w-4 h-4" strokeWidth={1.5} />
            Invite a friend
          </button>
        </div>

        <div className="rz-card p-5 sm:p-6 space-y-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-ink-2">
              <span>Time control</span>
              <span className="font-mono tabular-nums text-ink-3">
                Your {selectedTcObj.name.toLowerCase()} rating: {myCategoryRating}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {TIME_CONTROLS.map((tc) => (
                <button
                  key={tc.label}
                  type="button"
                  disabled={searching}
                  onClick={() => setSelectedTc(tc.label)}
                  className={[
                    'flex flex-col items-center justify-center rounded-[10px] border py-3 px-2 transition-colors disabled:opacity-50',
                    selectedTc === tc.label
                      ? 'bg-accent-soft border-accent/50 text-ink'
                      : 'bg-deep border-line text-ink-2 hover:border-line-strong hover:text-ink',
                  ].join(' ')}
                >
                  <span className="font-mono text-base font-medium tabular-nums">
                    {tc.label}
                  </span>
                  <span className="text-[11px] text-ink-3 mt-0.5">{tc.name}</span>
                </button>
              ))}
            </div>
          </div>

          {tab === 'quick' ? (
            searching ? (
              <div className="rounded-[12px] border border-line bg-deep p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Loader2 className="w-5 h-5 text-accent animate-spin shrink-0" strokeWidth={1.75} />
                    <div>
                      <p className="text-sm font-medium text-ink">
                        Finding a {selectedTc} opponent
                      </p>
                      <p className="text-xs font-mono tabular-nums text-ink-3">
                        Waiting {Math.floor(elapsedMs / 1000)}s · Range ±{range}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelSearch}
                    className="rz-btn-secondary inline-flex items-center gap-1 rounded-[8px] px-3 py-1.5 text-xs"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                    Cancel
                  </button>
                </div>

                {botOffer && (
                  <div className="rounded-[10px] border border-accent/35 bg-accent-soft p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Bot className="w-4 h-4 text-accent mt-0.5 shrink-0" strokeWidth={1.5} />
                      <div>
                        <p className="text-sm font-medium text-ink">
                          Play {botOffer.botName} instead
                        </p>
                        <p className="text-xs text-ink-2">
                          Rated players are quiet right now. Start an unrated game vs a clearly labelled bot (~{botOffer.approxRating}).
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleAcceptBotOffer()}
                      className="rz-btn-primary shrink-0 rounded-[8px] px-3.5 py-2 text-xs font-medium"
                    >
                      Play bot
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setBotOffer(null);
                  setElapsedMs(0);
                  setSearching(true);
                }}
                className="rz-btn-primary w-full h-12 rounded-[10px] text-[15px] font-medium inline-flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4" strokeWidth={1.75} />
                Find {selectedTc} match
              </button>
            )
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <span className="text-xs text-ink-2">Your side</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['white', 'random', 'black'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setColorPref(side)}
                      className={[
                        'rounded-[8px] border py-2 text-sm capitalize transition-colors',
                        colorPref === side
                          ? 'bg-raised border-line-strong text-ink font-medium'
                          : 'bg-deep border-line text-ink-2 hover:text-ink',
                      ].join(' ')}
                    >
                      {side}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-ink-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={inviteRated}
                  onChange={(e) => setInviteRated(e.target.checked)}
                  className="accent-[var(--rz-accent)]"
                />
                Rated game (updates Glicko-2 ratings)
              </label>

              <button
                type="button"
                disabled={creatingInvite}
                onClick={() => void handleCreateInvite()}
                className="rz-btn-primary w-full h-12 rounded-[10px] text-[15px] font-medium inline-flex items-center justify-center gap-2"
              >
                {creatingInvite ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Link2 className="w-4 h-4" strokeWidth={1.75} />
                )}
                Create invite link
              </button>
            </div>
          )}

          {error && (
            <p className="rounded-[8px] border border-danger/40 bg-danger-soft px-3 py-2 text-xs text-danger">
              {error}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
