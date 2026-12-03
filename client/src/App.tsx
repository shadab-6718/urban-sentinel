import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Layout } from './components/Layout';
import { CitizenLayout } from './components/CitizenLayout';

const PublicLandingPage = lazy(() => import('./pages/PublicLandingPage').then((m) => ({ default: m.PublicLandingPage })));
const CitizenAuthPage = lazy(() => import('./pages/CitizenAuthPage').then((m) => ({ default: m.CitizenAuthPage })));
const CitizenDashboard = lazy(() => import('./pages/CitizenDashboard').then((m) => ({ default: m.CitizenDashboard })));
const CitizenCrimeMap = lazy(() => import('./pages/CitizenCrimeMap').then((m) => ({ default: m.CitizenCrimeMap })));
const CitizenNewsPage = lazy(() => import('./pages/CitizenNewsPage').then((m) => ({ default: m.CitizenNewsPage })));
const CitizenReportIncidentPage = lazy(() => import('./pages/CitizenReportIncidentPage').then((m) => ({ default: m.CitizenReportIncidentPage })));
const CitizenMyReportsPage = lazy(() => import('./pages/CitizenMyReportsPage').then((m) => ({ default: m.CitizenMyReportsPage })));
const CitizenSafetyResourcesPage = lazy(() => import('./pages/CitizenSafetyResourcesPage').then((m) => ({ default: m.CitizenSafetyResourcesPage })));
const CitizenProfilePage = lazy(() => import('./pages/CitizenProfilePage').then((m) => ({ default: m.CitizenProfilePage })));

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const OverviewDashboard = lazy(() => import('./pages/OverviewDashboard').then((m) => ({ default: m.OverviewDashboard })));
const LiveCrimeMap = lazy(() => import('./pages/LiveCrimeMap').then((m) => ({ default: m.LiveCrimeMap })));
const IncidentManagement = lazy(() => import('./pages/IncidentManagement').then((m) => ({ default: m.IncidentManagement })));
const NewsIntelligence = lazy(() => import('./pages/NewsIntelligence').then((m) => ({ default: m.NewsIntelligence })));
const CrimeAnalytics = lazy(() => import('./pages/CrimeAnalytics').then((m) => ({ default: m.CrimeAnalytics })));
const EarlyWarningCenter = lazy(() => import('./pages/EarlyWarningCenter').then((m) => ({ default: m.EarlyWarningCenter })));
const VerificationCenter = lazy(() => import('./pages/VerificationCenter').then((m) => ({ default: m.VerificationCenter })));
const OfficialStatistics = lazy(() => import('./pages/OfficialStatistics').then((m) => ({ default: m.OfficialStatistics })));
const NotificationCenter = lazy(() => import('./pages/NotificationCenter').then((m) => ({ default: m.NotificationCenter })));
const UserManagement = lazy(() => import('./pages/UserManagement').then((m) => ({ default: m.UserManagement })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AdminCitizenReportsPage = lazy(() => import('./pages/AdminCitizenReportsPage').then((m) => ({ default: m.AdminCitizenReportsPage })));
const AdminDatasetsPage = lazy(() => import('./pages/AdminDatasetsPage').then((m) => ({ default: m.AdminDatasetsPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000,
      retry: 1,
    },
  },
});

function PublicStandaloneWrapper({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      <div className="bg-light-surface dark:bg-dark-surface border-b border-light-border dark:border-dark-border px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="font-headline text-title-md text-light-primary">
            ← Back to Urban Sentinel Public Home
          </Link>
          <div className="flex items-center gap-3 font-label text-label-md">
            <Link to="/citizen/login" className="text-light-primary hover:underline">Citizen Sign In</Link>
            <Link to="/register" className="px-3 py-1 rounded bg-light-primary text-white">Register</Link>
          </div>
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-4 py-6">{children}</div>
    </div>
  );
}

function AppRoutes() {
  const { user, loading, isCitizen } = useAuth();
  const queryClient = useQueryClient();
  const [selectedDistrict, setSelectedDistrict] = useState('ALL');
  const [dateWindow, setDateWindow] = useState(30);

  useEffect(() => {
    if (!user) queryClient.clear();
  }, [queryClient, user]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-background dark:bg-dark-background font-mono text-mono-md">
        Initializing URBAN SENTINEL...
      </div>
    );
  }

  // Unauthenticated public visitor routes
  if (!user) {
    return (
      <Routes>
        <Route path="/" element={<PublicLandingPage />} />
        <Route path="/public/map" element={<PublicStandaloneWrapper><CitizenCrimeMap /></PublicStandaloneWrapper>} />
        <Route path="/public/news" element={<PublicStandaloneWrapper><CitizenNewsPage /></PublicStandaloneWrapper>} />
        <Route path="/public/resources" element={<PublicStandaloneWrapper><CitizenSafetyResourcesPage /></PublicStandaloneWrapper>} />
        <Route path="/citizen/login" element={<CitizenAuthPage initialMode="login" />} />
        <Route path="/register" element={<CitizenAuthPage initialMode="register" />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/citizen/*" element={<Navigate to="/citizen/login" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // Citizen Authenticated Interface (Admin routes strictly inaccessible)
  if (isCitizen) {
    return (
      <Routes>
        <Route path="/citizen" element={<CitizenLayout />}>
          <Route index element={<Navigate to="/citizen/dashboard" replace />} />
          <Route path="home" element={<PublicLandingPage embeddedInPortal />} />
          <Route path="dashboard" element={<CitizenDashboard />} />
          <Route path="map" element={<CitizenCrimeMap />} />
          <Route path="news" element={<CitizenNewsPage />} />
          <Route path="report" element={<CitizenReportIncidentPage />} />
          <Route path="reports" element={<CitizenMyReportsPage />} />
          <Route path="resources" element={<CitizenSafetyResourcesPage />} />
          <Route path="profile" element={<CitizenProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/citizen/dashboard" replace />} />
      </Routes>
    );
  }

  // Administrator & Staff Command Interface
  return (
    <Routes>
      <Route
        element={
          <Layout
            selectedDistrict={selectedDistrict}
            setSelectedDistrict={setSelectedDistrict}
            dateWindow={dateWindow}
            setDateWindow={setDateWindow}
          />
        }
      >
        <Route path="/" element={<OverviewDashboard selectedDistrict={selectedDistrict} dateWindow={dateWindow} />} />
        <Route path="/map" element={<LiveCrimeMap selectedDistrict={selectedDistrict} />} />
        <Route path="/incidents" element={<IncidentManagement selectedDistrict={selectedDistrict} />} />
        <Route path="/citizen-reports" element={<AdminCitizenReportsPage selectedDistrict={selectedDistrict} />} />
        <Route path="/news" element={<NewsIntelligence selectedDistrict={selectedDistrict} />} />
        <Route path="/analytics" element={<CrimeAnalytics selectedDistrict={selectedDistrict} />} />
        <Route path="/warnings" element={<EarlyWarningCenter selectedDistrict={selectedDistrict} />} />
        <Route path="/verification" element={<VerificationCenter />} />
        <Route path="/statistics" element={<OfficialStatistics />} />
        <Route path="/datasets" element={<AdminDatasetsPage />} />
        <Route path="/notifications" element={<NotificationCenter />} />
        <Route path="/users" element={<UserManagement />} />
        <Route
          path="/settings"
          element={<SettingsPage selectedDistrict={selectedDistrict} onDefaultDistrictChange={setSelectedDistrict} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense
              fallback={
                <div className="min-h-screen flex items-center justify-center bg-light-background dark:bg-dark-background font-mono text-mono-md">
                  Loading URBAN SENTINEL...
                </div>
              }
            >
              <AppRoutes />
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
