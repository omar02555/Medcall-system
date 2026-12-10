import { useState } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { FullPageLoader } from '@/components/ui/Spinner';
import { ToastProvider } from '@/components/ui/Toast';
import { AuthProvider, useAuth } from '@/features/auth/AuthContext';
import { LoginPage } from '@/features/auth/LoginPage';
import { BookingsPage } from '@/features/bookings/BookingsPage';
import { CampaignsPage } from '@/features/campaigns/CampaignsPage';
import { ClubsPage } from '@/features/clubs/ClubsPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { FormsCenterPage } from '@/features/documents/FormsCenterPage';
import { PlayersPage } from '@/features/players/PlayersPage';
import { PublicBookingPage } from '@/features/publicBooking/PublicBookingPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { SportsPage } from '@/features/sports/SportsPage';
import { I18nProvider, useI18n } from '@/i18n/I18nContext';
import type { AppSectionId } from '@/types/domain';

function AuthenticatedWorkspace() {
  const { t } = useI18n();
  const { session, adminProfile, loading } = useAuth();

  const [activeSection, setActiveSection] = useState<AppSectionId>('dashboard');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [openAddCampaign, setOpenAddCampaign] = useState(false);
  const [openAddClub, setOpenAddClub] = useState(false);
  const [openAddSport, setOpenAddSport] = useState(false);

  if (loading) {
    return <FullPageLoader label={t.common.loading} />;
  }

  if (!session || !adminProfile) {
    return <LoginPage />;
  }

  const handleQuickAddCampaign = () => {
    setOpenAddCampaign(true);
    setActiveSection('campaigns');
  };

  const handleQuickAddClub = () => {
    setOpenAddClub(true);
    setActiveSection('clubs');
  };

  const handleQuickAddSport = () => {
    setOpenAddSport(true);
    setActiveSection('sports');
  };

  return (
    <AdminShell
      activeSection={activeSection}
      onSelectSection={(section) => {
        setSelectedPlayerId(null);
        setActiveSection(section);
      }}
    >
      <ErrorBoundary resetKey={activeSection}>
        {activeSection === 'dashboard' && (
          <DashboardPage
            onNavigate={setActiveSection}
            onQuickAddCampaign={handleQuickAddCampaign}
            onQuickAddClub={handleQuickAddClub}
            onQuickAddSport={handleQuickAddSport}
          />
        )}

        {activeSection === 'clubs' && (
          <ClubsPage
            openAddOnMount={openAddClub}
            onAddHandled={() => setOpenAddClub(false)}
          />
        )}

        {activeSection === 'sports' && (
          <SportsPage
            openAddOnMount={openAddSport}
            onAddHandled={() => setOpenAddSport(false)}
          />
        )}

        {activeSection === 'campaigns' && (
          <CampaignsPage
            openAddOnMount={openAddCampaign}
            onAddHandled={() => setOpenAddCampaign(false)}
          />
        )}

        {activeSection === 'bookings' && (
          <BookingsPage
            onOpenPlayerProfile={(playerId) => {
              setSelectedPlayerId(playerId);
              setActiveSection('players');
            }}
          />
        )}

        {activeSection === 'players' && (
          <PlayersPage
            selectedPlayerId={selectedPlayerId}
            onSelectPlayerId={setSelectedPlayerId}
          />
        )}

        {activeSection === 'forms' && <FormsCenterPage />}

        {activeSection === 'reports' && <ReportsPage />}

        {activeSection === 'settings' && <SettingsPage />}
      </ErrorBoundary>
    </AdminShell>
  );
}

function resolvePublicBookingToken(): string | null {
  if (typeof window === 'undefined') return null;
  const pathname = window.location.pathname;
  if (pathname === '/book' || pathname === '/book/') {
    return '';
  }
  if (pathname.startsWith('/book/')) {
    try {
      return decodeURIComponent(pathname.slice('/book/'.length).replace(/\/+$/, ''));
    } catch {
      return pathname.slice('/book/'.length).replace(/\/+$/, '');
    }
  }

  const searchParams = new URLSearchParams(window.location.search);
  const queryToken = searchParams.get('book');
  if (queryToken !== null) {
    return queryToken.trim();
  }

  const hash = window.location.hash.replace(/^#/, '');
  if (hash === '/book' || hash === '/book/') {
    return '';
  }
  if (hash.startsWith('/book/')) {
    try {
      return decodeURIComponent(hash.slice('/book/'.length).replace(/\/+$/, ''));
    } catch {
      return hash.slice('/book/'.length).replace(/\/+$/, '');
    }
  }

  return null;
}

export function App() {
  const publicBookingToken = resolvePublicBookingToken();

  return (
    <ErrorBoundary>
      <I18nProvider>
        <ToastProvider>
          {publicBookingToken !== null ? (
            <PublicBookingPage bookingToken={publicBookingToken} />
          ) : (
            <AuthProvider>
              <AuthenticatedWorkspace />
            </AuthProvider>
          )}
        </ToastProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}

export default App;
