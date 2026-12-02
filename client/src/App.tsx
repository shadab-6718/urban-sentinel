import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { OverviewDashboard } from './pages/OverviewDashboard';
import { LiveCrimeMap } from './pages/LiveCrimeMap';
import { IncidentManagement } from './pages/IncidentManagement';
import { NewsIntelligence } from './pages/NewsIntelligence';
import { CrimeAnalytics } from './pages/CrimeAnalytics';
import { EarlyWarningCenter } from './pages/EarlyWarningCenter';
import { VerificationCenter } from './pages/VerificationCenter';
import { OfficialStatistics } from './pages/OfficialStatistics';
import { NotificationCenter } from './pages/NotificationCenter';
import { UserManagement } from './pages/UserManagement';
import { SettingsPage } from './pages/SettingsPage';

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
  const [selectedDistrict, setSelectedDistrict] = useState('Hyderabad');
  const [dateWindow, setDateWindow] = useState(30);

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
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
