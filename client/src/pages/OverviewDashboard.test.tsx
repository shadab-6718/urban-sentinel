import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { AxiosResponse } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { OverviewDashboard } from './OverviewDashboard';

vi.mock('react-chartjs-2', () => ({
  Doughnut: () => null,
  Line: () => null,
}));

vi.mock('../components/TelanganaMap', () => ({
  TelanganaMap: () => null,
}));

vi.mock('../lib/api', () => ({
  api: { get: vi.fn() },
}));

describe('OverviewDashboard', () => {
  afterEach(() => vi.clearAllMocks());

  it('clearly explains when the current dashboard filters have no incident records', async () => {
    const responses: Record<string, unknown> = {
      '/dashboard/overview': {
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
      '/dashboard/crime-trends': { dailySeries: [] },
      '/dashboard/district-summary': [],
      '/dashboard/recent-incidents': [],
      '/dashboard/risk-summary': {},
      '/geo/incidents': { features: [] },
      '/analytics/category-distribution': [],
      '/news': [],
    };
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: { data: responses[url.split('?')[0]] },
    }) as AxiosResponse);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <OverviewDashboard selectedDistrict="ALL" dateWindow={30} />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      const statusTexts = screen.getAllByRole('status').map((element) => element.textContent ?? '');
      const incidentStatus = statusTexts.find((text) =>
        text.includes('No incident records match the current district and date filters.')
      );
      expect(incidentStatus).toContain('No incident records match the current district and date filters.');
      expect(incidentStatus).toContain(
        'News articles and state-level official statistics are shown separately and are not treated as incidents.'
      );
      expect(statusTexts).toContain('No active warnings. Warning generation requires recent matching incident records and a configured surge.');
      expect(statusTexts).toContain('No district master data is configured.');
    });
    expect(screen.getByText('No incident records match the current filters.')).toBeTruthy();
  });
});
