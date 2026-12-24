import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main className="mx-auto max-w-[440px] px-4 py-20 text-center space-y-4">
      <p className="font-mono text-sm text-ink-3">404</p>
      <h1 className="text-2xl font-medium text-ink">Square not found</h1>
      <p className="text-sm text-ink-2">That page does not exist on the board.</p>
      <Link
        to="/"
        className="rz-btn-primary inline-flex rounded-[8px] px-4 py-2 text-sm font-medium"
      >
        Back to RookZen
      </Link>
    </main>
  );
}
