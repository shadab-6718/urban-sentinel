import { api } from './api';

export interface DashboardOverviewResponse {
  data: {
    kpis: {
      totalReported: number;
      previousPeriodDeltaPct: number;
      previousPeriodDeltaCount: number;
      corroborated: number;
      officiallyVerified: number;
      pendingReview: number;
      highSeverity: number;
      activeWarnings: number;
      criticalWarnings: number;
      highWarnings: number;
      hotspotZones: number;
      topHotspotNames: string[];
    };
    weatherContext?: unknown;
  };
  meta?: {
    datasetLabel?: string;
  };
}

export function dashboardOverviewQueryOptions(district: string, days: number) {
  return {
    queryKey: ['dashboard', 'overview', district, days] as const,
    queryFn: async () =>
      (await api.get<DashboardOverviewResponse>(
        `/dashboard/overview?district=${encodeURIComponent(district)}&days=${days}`
      )).data,
  };
}
