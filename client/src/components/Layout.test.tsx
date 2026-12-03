import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { AxiosResponse } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { Layout } from './Layout';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { fullName: 'Test Admin', role: 'SUPER_ADMIN' },
    logout: vi.fn(),
    hasPerm: () => true,
  }),
}));

vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'dark', setTheme: vi.fn() }),
}));

vi.mock('../lib/socket', () => ({
  getSocket: () => null,
}));

vi.mock('../lib/api', () => ({
  api: { get: vi.fn() },
}));

describe('Layout data source and district controls', () => {
  afterEach(() => vi.clearAllMocks());

  it('uses the database source label and actual empty district lookup instead of demo values', async () => {
    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url.startsWith('/dashboard/overview')) {
        return {
          data: {
            data: {
              kpis: {
                totalReported: 0,
                previousPeriodDeltaPct: 0,
                previousPeriodDeltaCount: 0,
                corroborated: 0,
                officiallyVerified: 0,
                pendingReview: 0,
                highSeverity: 0,
                activeWarnings: 0,
                criticalWarnings: 0,
                highWarnings: 0,
                hotspotZones: 0,
                topHotspotNames: [],
              },
            },
            meta: { datasetLabel: 'DATABASE' },
          },
        } as AxiosResponse;
      }
      if (url === '/incidents/meta/options') {
        return { data: { data: { districts: [] } } } as AxiosResponse;
      }
      if (url === '/notifications') {
        return { data: { data: [], meta: { unreadCount: 0 } } } as AxiosResponse;
      }
      return { data: { data: [] } } as AxiosResponse;
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route
              element={
                <Layout
                  selectedDistrict="ALL"
                  setSelectedDistrict={vi.fn()}
                  dateWindow={30}
                  setDateWindow={vi.fn()}
                />
              }
            >
              <Route index element={<div>Dashboard route</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain(
        'DATABASE RECORDS — LIVE APPLICATION DATA'
      );
      expect(screen.getByRole('combobox', { name: 'Select Telangana District' }).textContent).toContain(
        'All Telangana (0 districts configured)'
      );
    });
    expect(screen.queryByRole('option', { name: 'Hyderabad' })).toBeNull();
    expect(screen.queryByText(/TS-DEMO-2026/)).toBeNull();
  });
});
