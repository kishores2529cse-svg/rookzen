import { Link } from 'react-router';

export function Footer() {
  return (
    <footer className="border-t border-line py-6 mt-auto">
      <div className="mx-auto flex max-w-[1280px] flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 text-xs text-ink-3">
        <span>RookZen — Calm, fast online chess</span>
        <div className="flex items-center gap-4">
          <Link to="/privacy" className="hover:text-ink-2 transition-colors">
            Privacy
          </Link>
          <Link to="/terms" className="hover:text-ink-2 transition-colors">
            Terms
          </Link>
          <a
            href="https://stockfishchess.org/"
            target="_blank"
            rel="noreferrer"
            className="hover:text-ink-2 transition-colors"
          >
            Engine: Stockfish (GPLv3)
          </a>
        </div>
      </div>
    </footer>
  );
}
