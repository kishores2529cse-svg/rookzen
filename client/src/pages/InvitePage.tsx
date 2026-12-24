import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Loader2 } from 'lucide-react';
import type { GameSnapshot } from '@rookzen/shared';
import { apiFetch } from '../lib/api';
import { useAuthStore } from '../stores/useAuthStore';

export function InvitePage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const ensureGuestSession = useAuthStore((s) => s.ensureGuestSession);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Joining game — RookZen';
    let cancelled = false;

    const join = async () => {
      if (!code) {
        setError('Invalid invite link');
        return;
      }
      try {
        await ensureGuestSession();
        const res = await apiFetch<{ game: GameSnapshot }>(
          `/api/games/join/${encodeURIComponent(code)}`,
          { method: 'POST' },
        );
        if (!cancelled) {
          navigate(`/game/${res.game.publicId}`, { replace: true });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to join game');
        }
      }
    };

    void join();
    return () => {
      cancelled = true;
    };
  }, [code, ensureGuestSession, navigate]);

  return (
    <main className="mx-auto max-w-[420px] px-4 py-16">
      <div className="rz-card p-6 text-center space-y-4">
        {error ? (
          <>
            <h1 className="text-lg font-medium text-ink">Could not join game</h1>
            <p className="text-sm text-ink-2">{error}</p>
            <Link
              to="/match"
              className="rz-btn-primary inline-flex rounded-[8px] px-4 py-2 text-sm font-medium"
            >
              Start a new game
            </Link>
          </>
        ) : (
          <>
            <Loader2 className="w-6 h-6 mx-auto text-accent animate-spin" strokeWidth={1.75} />
            <h1 className="text-base font-medium text-ink">Joining your game…</h1>
            <p className="text-xs text-ink-3">Setting up a guest seat and opening the board.</p>
          </>
        )}
      </div>
    </main>
  );
}
