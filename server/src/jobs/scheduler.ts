import { logger } from '../config/logger';
import { dataStore } from '../repositories/dataStore';
import { syncLiveNewsAndExtractThefts } from '../services/newsIngestionService';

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

  // Initial live news + theft extraction shortly after startup, then every 5 minutes
  const initialTimer = setTimeout(() => {
    void syncLiveNewsAndExtractThefts().catch((err) =>
      logger.warn('Initial live news sync failed', { error: (err as Error).message })
    );
  }, 3000);

  const newsTimer = setInterval(() => {
    void syncLiveNewsAndExtractThefts().catch((err) =>
      logger.warn('Scheduled live news sync failed', { error: (err as Error).message })
    );
  }, 5 * 60 * 1000);

  return () => {
    clearInterval(intelTimer);
    clearTimeout(initialTimer);
    clearInterval(newsTimer);
  };
}
