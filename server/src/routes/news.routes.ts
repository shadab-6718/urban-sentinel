import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth';
import { dataStore } from '../repositories/dataStore';
import { syncTelanganaCrimeNews } from '../integrations/externalServices';
import { sendError, sendSuccess } from '../utils/formatters';

const router = Router();
router.use(authenticate);

router.get('/sources', requirePermission('news:read'), (_req, res) => {
  const sources = Array.from(new Set(dataStore.getState().newsArticles.map((n) => n.sourceName)));
  return sendSuccess(res, {
    sources,
    disclaimer: 'News articles are public/demo media reports and are never automatically treated as verified police incidents.',
  });
});

router.get('/', requirePermission('news:read'), (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const district = typeof req.query.district === 'string' ? req.query.district : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const trustLevel = typeof req.query.trustLevel === 'string' ? req.query.trustLevel : '';

  const filtered = dataStore.getState().newsArticles.filter((n) => {
    if (search && !`${n.title} ${n.summary} ${n.locality ?? ''} ${n.sourceName}`.toLowerCase().includes(search)) {
      return false;
    }
    if (district && district !== 'ALL' && n.districtId !== district && n.districtName?.toLowerCase() !== district.toLowerCase()) {
      return false;
    }
    if (category && category !== 'ALL' && n.categoryId !== category && n.categoryName !== category) {
      return false;
    }
    if (trustLevel && trustLevel !== 'ALL' && n.trustLevel !== trustLevel) {
      return false;
    }
    return true;
  });

  return sendSuccess(res, filtered, { total: filtered.length });
});

router.get('/:id', requirePermission('news:read'), (req, res) => {
  const article = dataStore.getState().newsArticles.find((n) => n.id === req.params.id);
  if (!article) return sendError(res, 404, 'NOT_FOUND', 'News article not found');
  return sendSuccess(res, article);
});

router.post('/sync', requirePermission('news:sync'), async (req, res) => {
  const state = dataStore.getState();
  const existingHashes = new Set(state.newsArticles.map((n) => n.contentHash));
  const { articles, result } = await syncTelanganaCrimeNews(existingHashes, state.districts, state.categories);

  if (articles.length > 0) {
    state.newsArticles.unshift(...articles);
  }

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'NEWS_SYNC_TRIGGERED',
    entityType: 'NEWS',
    details: result as unknown as Record<string, unknown>,
    ipAddress: req.ip,
  });

  return sendSuccess(res, result);
});

router.post('/:id/corroborate', requirePermission('incidents:verify'), (req, res) => {
  const state = dataStore.getState();
  const article = state.newsArticles.find((n) => n.id === req.params.id);
  if (!article) return sendError(res, 404, 'NOT_FOUND', 'News article not found');

  article.isCorroborated = true;
  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'NEWS_CORROBORATED',
    entityType: 'NEWS',
    entityId: article.id,
    ipAddress: req.ip,
  });

  return sendSuccess(res, article);
});

export default router;
