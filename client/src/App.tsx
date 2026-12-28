import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { WakeupBanner } from './components/layout/WakeupBanner';
import { InstallPrompt } from './components/layout/InstallPrompt';
import { UpdateToast } from './components/layout/UpdateToast';
import { useAuthStore } from './stores/useAuthStore';
import { LandingPage } from './pages/LandingPage';

const PlayPage = lazy(() => import('./pages/PlayPage').then((m) => ({ default: m.PlayPage })));
const QuickMatchPage = lazy(() =>
  import('./pages/QuickMatchPage').then((m) => ({ default: m.QuickMatchPage })),
);
const OnlineGamePage = lazy(() =>
  import('./pages/OnlineGamePage').then((m) => ({ default: m.OnlineGamePage })),
);
const InvitePage = lazy(() =>
  import('./pages/InvitePage').then((m) => ({ default: m.InvitePage })),
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const StartGameReplicaPage = lazy(() =>
  import('./pages/StartGameReplicaPage').then((m) => ({ default: m.StartGameReplicaPage })),
);

export function App() {
  const fetchMe = useAuthStore((s) => s.fetchMe);

  useEffect(() => {
    void fetchMe();
  }, [fetchMe]);

  return (
    <BrowserRouter>
      <div className="flex min-h-[100dvh] flex-col bg-bg text-ink">
        <Header />
        <div className="flex-1">
          <ErrorBoundary>
            <Suspense
              fallback={
                <div className="mx-auto max-w-[1280px] px-4 py-16 text-center text-sm text-ink-3">
                  Loading…
                </div>
              }
            >
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/play" element={<PlayPage />} />
                <Route path="/match" element={<QuickMatchPage />} />
                <Route path="/join/:code" element={<InvitePage />} />
                <Route path="/game/:id" element={<OnlineGamePage />} />
                <Route path="/u/:handle" element={<ProfilePage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/start-game-replica" element={<StartGameReplicaPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
        <Footer />
        <WakeupBanner />
        <InstallPrompt />
        <UpdateToast />
      </div>
    </BrowserRouter>
  );
}
export default App;
