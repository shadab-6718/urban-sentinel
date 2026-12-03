import { logger } from '../config/logger';
import { dataStore } from '../repositories/dataStore';
import { syncLiveNewsAndExtractThefts } from '../services/newsIngestionService';
import { persistSyncedNewsArticles, syncTelanganaCrimeNews } from '../integrations/externalServices';

function getErrorMetadata(error: unknown) {
  const errorName = error instanceof Error ? error.name : 'UnknownError';
  const errorCode = typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : 'UNKNOWN';
  return { errorName, errorCode };
}

export function startBackgroundJobs() {
  const intelTimer = dataStore.prisma
    ? null
    : setInterval(() => {
      try {
        const intel = dataStore.recomputeIntelligence();
        logger.info('Scheduled intelligence engine refresh complete', {
          riskZones: intel.riskZones.length,
          activeWarnings: intel.earlyWarnings.filter((w) => w.status === 'ACTIVE').length,
        });
      } catch (err) {
        logger.error('Scheduled intelligence refresh failed', getErrorMetadata(err));
      }
    }, 15 * 60 * 1000);

  if (dataStore.prisma) {
    logger.warn('Scheduled intelligence refresh is disabled for PostgreSQL storage; database-backed recomputation is not configured');
  }

  const syncNews = async () => {
    try {
      const prisma = dataStore.prisma;
      if (prisma) {
        const articleRows = await prisma.newsArticle.findMany({ select: { contentHash: true } });
        const { articles, result } = await syncTelanganaCrimeNews(
          new Set(articleRows.map((article) => article.contentHash))
        );
        const insertedCount = await persistSyncedNewsArticles(prisma, articles);
        logger.info('Scheduled database news sync completed', {
          provider: result.provider,
          fetchedCount: result.fetchedCount,
          insertedCount,
          deduplicatedCount: result.deduplicatedCount + articles.length - insertedCount,
          rejectedCount: result.rejectedCount,
        });
        return;
      }

      const result = await syncLiveNewsAndExtractThefts();
      logger.info('Scheduled local news sync completed', {
        provider: result.provider,
        fetchedCount: result.fetchedCount,
        insertedCount: result.insertedCount,
        createdIncidentsCount: result.createdIncidentsCount,
      });
    } catch (error) {
      logger.error('Scheduled news sync failed', getErrorMetadata(error));
    }
  };

  // Local storage extracts incidents from reports; PostgreSQL persists articles but needs a DB-backed extractor.
  const newsSyncInterval = dataStore.prisma ? 60 * 60 * 1000 : 5 * 60 * 1000;
  const initialTimer = dataStore.prisma
    ? null
    : setTimeout(() => void syncNews(), 3000);
  const newsTimer = setInterval(() => void syncNews(), newsSyncInterval);

  return () => {
    if (intelTimer) clearInterval(intelTimer);
    if (initialTimer) clearTimeout(initialTimer);
    clearInterval(newsTimer);
  };
}
