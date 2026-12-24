import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Check, Download, Edit3, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import {
  formatTermination,
  type GameHistoryItem,
  type PublicUserProfile,
  type TimeCategory,
} from '@rookzen/shared';
import { apiFetch } from '../lib/api';
import { downloadTextFile } from '../lib/pgn';
import { useAuthStore } from '../stores/useAuthStore';

const CATEGORIES: Array<{ key: TimeCategory; label: string }> = [
  { key: 'bullet', label: 'Bullet' },
  { key: 'blitz', label: 'Blitz' },
  { key: 'rapid', label: 'Rapid' },
  { key: 'classical', label: 'Classical' },
];

export function ProfilePage() {
  const { handle } = useParams<{ handle: string }>();
  const { user, googleEnabled, updateProfile, logout } = useAuthStore();

  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [games, setGames] = useState<GameHistoryItem[]>([]);
  const [totalGames, setTotalGames] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftHandle, setDraftHandle] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isOwn = Boolean(user && handle && user.handle.toLowerCase() === handle.toLowerCase());

  useEffect(() => {
    document.title = handle ? `${handle} — RookZen` : 'Profile — RookZen';
    if (!handle) return;
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [pRes, gRes] = await Promise.all([
          apiFetch<{ profile: PublicUserProfile }>(
            `/api/users/${encodeURIComponent(handle)}`,
          ),
          apiFetch<{ games: GameHistoryItem[]; total: number }>(
            `/api/users/${encodeURIComponent(handle)}/games?limit=30`,
          ),
        ]);
        if (!active) return;
        setProfile(pRes.profile);
        setGames(gRes.games);
        setTotalGames(gRes.total);
        setDraftName(pRes.profile.displayName);
        setDraftHandle(pRes.profile.handle);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Profile not found');
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [handle]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await updateProfile({
        displayName: draftName.trim(),
        handle: draftHandle.trim().toLowerCase(),
      });
      setProfile({
        handle: updated.handle,
        displayName: updated.displayName,
        isGuest: updated.isGuest,
        avatarUrl: updated.avatarUrl,
        ratings: updated.ratings,
        stats: updated.stats,
        createdAt: updated.createdAt,
      });
      setEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPgn = async (publicId: string) => {
    const res = await fetch(`/api/games/${encodeURIComponent(publicId)}/pgn`, {
      credentials: 'include',
    });
    if (!res.ok) return;
    const text = await res.text();
    downloadTextFile(`rookzen-${publicId}.pgn`, text);
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-[900px] px-4 py-16 text-center">
        <Loader2 className="w-6 h-6 mx-auto text-accent animate-spin" strokeWidth={1.75} />
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="mx-auto max-w-[460px] px-4 py-16">
        <div className="rz-card p-6 text-center space-y-4">
          <h1 className="text-lg font-medium text-ink">Player not found</h1>
          <p className="text-sm text-ink-2">{error ?? 'No player matches this handle.'}</p>
          <Link to="/" className="rz-btn-primary inline-flex rounded-[8px] px-4 py-2 text-sm font-medium">
            Back home
          </Link>
        </div>
      </main>
    );
  }

  const totalRecord = profile.stats.wins + profile.stats.losses + profile.stats.draws;

  return (
    <main className="mx-auto max-w-[960px] px-4 sm:px-6 py-8 sm:py-10 space-y-6 rz-enter">
      {/* Header card */}
      <section className="rz-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt=""
              className="w-14 h-14 rounded-[12px] object-cover border border-line shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-[12px] bg-raised border border-line flex items-center justify-center text-xl font-medium text-ink-2 shrink-0">
              {profile.displayName[0]?.toUpperCase() ?? 'P'}
            </div>
          )}

          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-medium text-ink truncate">
                {profile.displayName}
              </h1>
              <span className="rounded-[5px] border border-line bg-raised px-2 py-0.5 text-[11px] text-ink-2">
                {profile.isGuest ? 'Guest' : 'Verified'}
              </span>
            </div>
            <p className="font-mono text-xs text-ink-3">@{profile.handle}</p>
            <p className="text-xs text-ink-2 pt-0.5 font-mono tabular-nums">
              {profile.stats.wins}W · {profile.stats.draws}D · {profile.stats.losses}L ({totalRecord} games)
            </p>
          </div>
        </div>

        {isOwn && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="rz-btn-secondary inline-flex items-center gap-1.5 rounded-[8px] px-3 py-2 text-xs font-medium"
            >
              <Edit3 className="w-3.5 h-3.5" strokeWidth={1.5} />
              Edit profile
            </button>
            {profile.isGuest && googleEnabled && (
              <a
                href={`/api/auth/google?returnTo=${encodeURIComponent(`/u/${profile.handle}`)}`}
                className="rz-btn-primary inline-flex items-center gap-1.5 rounded-[8px] px-3.5 py-2 text-xs font-medium"
              >
                <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                Save with Google
              </a>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="rz-btn-ghost inline-flex items-center gap-1.5 rounded-[8px] px-3 py-2 text-xs"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
              Sign out
            </button>
          </div>
        )}
      </section>

      {isOwn && profile.isGuest && !googleEnabled && (
        <section className="rounded-[12px] border border-line bg-card px-4 py-3 text-xs text-ink-2">
          Your guest session and games are saved in MongoDB. Once Google OAuth credentials are configured on the server, you can upgrade to a permanent Google account without losing any games or ratings.
        </section>
      )}

      {editing && isOwn && (
        <form onSubmit={(e) => void handleSave(e)} className="rz-card p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-ink-2">Display name</span>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                minLength={2}
                maxLength={32}
                required
                className="w-full rounded-[8px] border border-line bg-deep px-3 py-2 text-sm text-ink"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-ink-2">Handle</span>
              <input
                type="text"
                value={draftHandle}
                onChange={(e) => setDraftHandle(e.target.value)}
                minLength={3}
                maxLength={24}
                required
                className="w-full rounded-[8px] border border-line bg-deep px-3 py-2 font-mono text-sm text-ink"
              />
            </label>
          </div>
          {saveError && <p className="text-xs text-danger">{saveError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rz-btn-secondary rounded-[8px] px-3 py-1.5 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rz-btn-primary inline-flex items-center gap-1.5 rounded-[8px] px-3.5 py-1.5 text-xs font-medium"
            >
              <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      )}

      {/* Ratings per time category */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {CATEGORIES.map(({ key, label }) => {
          const r = profile.ratings[key];
          return (
            <div key={key} className="rz-card p-4 space-y-1">
              <p className="text-xs text-ink-3">{label}</p>
              <p className="font-mono text-2xl font-medium tabular-nums text-ink">
                {r.rating}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-ink-3">
                RD {Math.round(r.rd)} · {r.games} {r.games === 1 ? 'game' : 'games'}
              </p>
            </div>
          );
        })}
      </section>

      {/* Game history */}
      <section className="rz-card overflow-hidden">
        <div className="border-b border-line px-4 py-3 flex items-center justify-between">
          <h2 className="text-sm font-medium text-ink">Game history</h2>
          <span className="font-mono text-xs tabular-nums text-ink-3">{totalGames} total</span>
        </div>

        {games.length === 0 ? (
          <div className="px-4 py-10 text-center space-y-3">
            <p className="text-sm text-ink-2">No online games yet.</p>
            <Link
              to="/match"
              className="rz-btn-primary inline-flex rounded-[8px] px-4 py-2 text-xs font-medium"
            >
              Play your first game
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {games.map((g) => {
              const asWhite = g.white.handle.toLowerCase() === profile.handle.toLowerCase();
              const opp = asWhite ? g.black : g.white;
              const myDelta = asWhite ? g.white.ratingDelta : g.black.ratingDelta;
              const outcome =
                g.status === 'active'
                  ? 'Live'
                  : g.status === 'aborted'
                    ? 'Aborted'
                    : g.result === '1/2-1/2'
                      ? 'Draw'
                      : (g.result === '1-0') === asWhite
                        ? 'Win'
                        : 'Loss';
              const outcomeClass =
                outcome === 'Win'
                  ? 'text-accent'
                  : outcome === 'Loss'
                    ? 'text-danger'
                    : 'text-ink-2';

              return (
                <li
                  key={g.publicId}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-raised/40 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs font-medium w-12 ${outcomeClass}`}>{outcome}</span>
                      <Link
                        to={`/game/${g.publicId}`}
                        className="text-sm text-ink hover:text-accent transition-colors truncate"
                      >
                        vs {opp.displayName}
                      </Link>
                      <span className="font-mono text-xs text-ink-3 tabular-nums">
                        {g.timeControl.label}
                      </span>
                      {typeof myDelta === 'number' && myDelta !== 0 && (
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            myDelta > 0 ? 'text-accent' : 'text-danger'
                          }`}
                        >
                          {myDelta > 0 ? `+${myDelta}` : myDelta}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-3 pl-14">
                      {formatTermination(g.termination)} · {Math.ceil(g.plyCount / 2)} moves
                      {g.rated ? ' · Rated' : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDownloadPgn(g.publicId)}
                    title="Download PGN"
                    aria-label={`Download PGN for game ${g.publicId}`}
                    className="rz-btn-ghost rounded-[7px] p-2 shrink-0"
                  >
                    <Download className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
