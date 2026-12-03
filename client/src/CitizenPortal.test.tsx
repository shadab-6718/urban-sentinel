import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AxiosResponse } from 'axios';
import { api } from './lib/api';
import { ThemeProvider } from './context/ThemeContext';
import { PublicLandingPage } from './pages/PublicLandingPage';
import { CitizenLayout } from './components/CitizenLayout';

const mockUseAuth = vi.fn();

vi.mock('./context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('./lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

describe('Citizen Public Landing and Citizen Portal Navigation', () => {
  afterEach(() => vi.clearAllMocks());

  it('renders the public safety landing page for unauthenticated visitors instead of Admin UI', async () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isCitizen: false,
      loading: false,
      logout: vi.fn(),
      hasPerm: () => false,
    });

    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: {
          metrics: {
            verifiedIncidentsCount: 0,
            telanganaNewsArticlesCount: 638,
            hyderabadNewsArticlesCount: 163,
            telanganaEventClustersCount: 604,
            officialStatisticsCount: 9,
            activePublicAlertsCount: 0,
          },
          officialStatistics: [],
          recentNews: [],
          activeAlerts: [],
        },
      },
    } as AxiosResponse);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <MemoryRouter>
            <PublicLandingPage />
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Public Safety Intelligence & Citizen Reporting/i)).toBeTruthy();
      expect(screen.getByText('638')).toBeTruthy();
      expect(screen.getByText('163')).toBeTruthy();
    });

    expect(screen.getByRole('link', { name: /Report an Incident/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Citizen Sign In/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Officer Portal/i })).toBeTruthy();
    expect(screen.queryByText(/Verification Center/i)).toBeNull();
  });

  it('renders dedicated Citizen navigation with all required citizen links and no admin links', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'c1', fullName: 'Citizen User', email: 'c@example.test', role: 'CITIZEN' },
      isCitizen: true,
      loading: false,
      logout: vi.fn(),
      hasPerm: () => false,
    });

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/citizen/dashboard']}>
          <CitizenLayout />
        </MemoryRouter>
      </ThemeProvider>
    );

    for (const label of [
      'Home',
      'Dashboard',
      'Crime Map',
      'News & Updates',
      'Report Incident',
      'My Reports',
      'Safety Resources',
      'Profile',
    ]) {
      expect(screen.getByRole('link', { name: label })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Logout' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /User Management/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Verification Center/i })).toBeNull();
  });
});
