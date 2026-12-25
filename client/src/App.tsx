import { useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { WakeupBanner } from './components/layout/WakeupBanner';
import { InstallPrompt } from './components/layout/InstallPrompt';
import { UpdateToast } from './components/layout/UpdateToast';
import { useAuthStore } from './stores/useAuthStore';
import { LandingPage } from './pages/LandingPage';
import { PlayPage } from './pages/PlayPage';
import { QuickMatchPage } from './pages/QuickMatchPage';
import { OnlineGamePage } from './pages/OnlineGamePage';
import { InvitePage } from './pages/InvitePage';
import { ProfilePage } from './pages/ProfilePage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { NotFoundPage } from './pages/NotFoundPage';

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
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/play" element={<PlayPage />} />
              <Route path="/match" element={<QuickMatchPage />} />
              <Route path="/join/:code" element={<InvitePage />} />
              <Route path="/game/:id" element={<OnlineGamePage />} />
              <Route path="/u/:handle" element={<ProfilePage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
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
