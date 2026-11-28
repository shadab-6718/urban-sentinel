import { logger } from '../config/logger';
import { dataStore } from '../repositories/dataStore';
import { syncTelanganaCrimeNews } from '../integrations/externalServices';

export function startBackgroundJobs() {
  // Periodic intelligence refresh every 15 minutes
  const intelTimer = setInterval(() => {
    try {
      const intel = dataStore.recomputeIntelligence();
      logger.info('Scheduled intelligence engine refresh complete', {
        riskZones: intel.riskZones.length,
        activeWarnings: intel.earlyWarnings.filter((w) => w.status === 'ACTIVE').length,
      });
    } catch (err) {
      logger.error('Scheduled intelligence refresh failed', { error: (err as Error).message });
    }
  }, 15 * 60 * 1000);

  // Periodic news sync every 60 minutes (gracefully no-ops if API keys aren't configured)
  const newsTimer = setInterval(async () => {
    const state = dataStore.getState();
    const hashes = new Set(state.newsArticles.map((n) => n.contentHash));
    const { articles, result } = await syncTelanganaCrimeNews(hashes, state.districts, state.categories);
    if (articles.length > 0) {
      state.newsArticles.unshift(...articles);
      logger.info('Scheduled news sync inserted articles', { count: articles.length, provider: result.provider });
    }
  }, 60 * 60 * 1000);

  return () => {
    clearInterval(intelTimer);
    clearInterval(newsTimer);
  };
}
