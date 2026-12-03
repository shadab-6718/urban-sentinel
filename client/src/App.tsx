import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Layout } from './components/Layout';

const LoginPage = lazy(() => import('./pages/LoginPage').then((module) => ({ default: module.LoginPage })));
const OverviewDashboard = lazy(() => import('./pages/OverviewDashboard').then((module) => ({ default: module.OverviewDashboard })));
const LiveCrimeMap = lazy(() => import('./pages/LiveCrimeMap').then((module) => ({ default: module.LiveCrimeMap })));
const IncidentManagement = lazy(() => import('./pages/IncidentManagement').then((module) => ({ default: module.IncidentManagement })));
const NewsIntelligence = lazy(() => import('./pages/NewsIntelligence').then((module) => ({ default: module.NewsIntelligence })));
const CrimeAnalytics = lazy(() => import('./pages/CrimeAnalytics').then((module) => ({ default: module.CrimeAnalytics })));
const EarlyWarningCenter = lazy(() => import('./pages/EarlyWarningCenter').then((module) => ({ default: module.EarlyWarningCenter })));
const VerificationCenter = lazy(() => import('./pages/VerificationCenter').then((module) => ({ default: module.VerificationCenter })));
const OfficialStatistics = lazy(() => import('./pages/OfficialStatistics').then((module) => ({ default: module.OfficialStatistics })));
const NotificationCenter = lazy(() => import('./pages/NotificationCenter').then((module) => ({ default: module.NotificationCenter })));
const UserManagement = lazy(() => import('./pages/UserManagement').then((module) => ({ default: module.UserManagement })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000,
      retry: 1,
    },
  },
});

function AppRoutes() {
  const { user, loading } = useAuth();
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

  if (!user) {
    return <LoginPage />;
  }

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
        <Route path="/news" element={<NewsIntelligence selectedDistrict={selectedDistrict} />} />
        <Route path="/analytics" element={<CrimeAnalytics selectedDistrict={selectedDistrict} />} />
        <Route path="/warnings" element={<EarlyWarningCenter selectedDistrict={selectedDistrict} />} />
        <Route path="/verification" element={<VerificationCenter />} />
        <Route path="/statistics" element={<OfficialStatistics />} />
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
