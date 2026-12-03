import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { AxiosResponse } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { NewsIntelligence } from './NewsIntelligence';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ hasPerm: () => true }),
}));

vi.mock('../lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

describe('NewsIntelligence', () => {
  afterEach(() => vi.clearAllMocks());

  it('renders article pagination once and outside the article selection buttons', async () => {
    const articles = ['First headline', 'Second headline'].map((title, index) => ({
      id: `article-${index}`,
      title,
      summary: 'Article summary',
      url: 'https://example.test/article',
      sourceName: 'Test source',
      publishedAt: '2026-12-01T00:00:00.000Z',
      relevanceScore: 0.8,
      trustLevel: 'LOW',
      isCorroborated: false,
      isDemo: false,
    }));

    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url.startsWith('/news/events')) {
        return {
          data: { data: [], meta: { page: 1, limit: 50, total: 0, totalPages: 1 } },
        } as AxiosResponse;
      }
      return {
        data: { data: articles, meta: { page: 1, limit: 50, total: 51, totalPages: 2 } },
      } as AxiosResponse;
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <NewsIntelligence selectedDistrict="ALL" />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('First headline')).toHaveLength(2);
      expect(screen.getAllByRole('button', { name: 'Next' })).toHaveLength(1);
    });

    const articleList = container.querySelector('.divide-y');
    expect(articleList).not.toBeNull();
    expect(articleList?.querySelectorAll('button button')).toHaveLength(0);
    expect(articleList?.querySelectorAll(':scope > button')).toHaveLength(2);
  });
});
