import { useState } from 'react';
import { Link, NavLink } from 'react-router';
import { Menu, X } from 'lucide-react';
import { Logo } from './Logo';
import {
  EngineCitadelIcon,
  OnlineArenaIcon,
  SoundOffIcon,
  SoundOnIcon,
  ThemeCycleIcon,
} from './NavIcons';
import { usePrefsStore } from '../../stores/usePrefsStore';
import { useAuthStore } from '../../stores/useAuthStore';

export function Header() {
  const { theme, toggleTheme, soundEnabled, toggleSound } = usePrefsStore();
  const user = useAuthStore((s) => s.user);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    [
      'px-3 py-1.5 rounded-[8px] text-sm transition-colors',
      isActive ? 'bg-raised text-ink font-medium' : 'text-ink-2 hover:text-ink hover:bg-raised/60',
    ].join(' ');

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/92 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="shrink-0" aria-label="RookZen home">
            <Logo />
          </Link>
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            <NavLink to="/match" className={navLinkClass}>
              <span className="inline-flex items-center gap-2">
                <OnlineArenaIcon className="w-[16px] h-[16px] text-accent" />
                Play online
              </span>
            </NavLink>
            <NavLink to="/play" className={navLinkClass}>
              <span className="inline-flex items-center gap-2">
                <EngineCitadelIcon className="w-[16px] h-[16px] text-gold" />
                Computer
              </span>
            </NavLink>
          </nav>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Unmute sound effects'}
            title={soundEnabled ? 'Sound on' : 'Sound muted'}
            className="rz-btn-ghost flex h-9 w-9 items-center justify-center rounded-[8px]"
          >
            {soundEnabled ? (
              <SoundOnIcon className="w-[17px] h-[17px]" />
            ) : (
              <SoundOffIcon className="w-[17px] h-[17px]" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            className="rz-btn-ghost flex h-9 w-9 items-center justify-center rounded-[8px]"
          >
            <ThemeCycleIcon dark={theme === 'dark'} className="w-[17px] h-[17px]" />
          </button>

          {user && (
            <Link
              to={`/u/${encodeURIComponent(user.handle)}`}
              className="hidden sm:inline-flex items-center gap-2 rounded-[8px] border border-line bg-card px-2.5 h-9 text-sm text-ink-2 hover:text-ink hover:border-line-strong transition-colors"
            >
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="w-5 h-5 rounded-[5px] object-cover" />
              ) : (
                <span className="w-5 h-5 rounded-[5px] bg-raised flex items-center justify-center text-[11px] font-medium text-ink">
                  {user.displayName[0]?.toUpperCase() ?? 'G'}
                </span>
              )}
              <span className="max-w-[110px] truncate">{user.displayName}</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="rz-btn-ghost flex md:hidden h-9 w-9 items-center justify-center rounded-[8px]"
          >
            {mobileOpen ? (
              <X className="w-[18px] h-[18px]" strokeWidth={1.5} />
            ) : (
              <Menu className="w-[18px] h-[18px]" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          className="md:hidden border-t border-line bg-card px-4 py-3 flex flex-col gap-1"
          aria-label="Mobile navigation"
        >
          <NavLink to="/match" onClick={() => setMobileOpen(false)} className={navLinkClass}>
            Play online
          </NavLink>
          <NavLink to="/play" onClick={() => setMobileOpen(false)} className={navLinkClass}>
            Computer
          </NavLink>
          {user && (
            <NavLink
              to={`/u/${encodeURIComponent(user.handle)}`}
              onClick={() => setMobileOpen(false)}
              className={navLinkClass}
            >
              Profile ({user.displayName})
            </NavLink>
          )}
        </nav>
      )}
    </header>
  );
}
