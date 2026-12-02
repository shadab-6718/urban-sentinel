import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { toNewsArticleRecord, newsArticleLabels } from '../repositories/databaseRecords';
import { dataStore } from '../repositories/dataStore';
import { syncTelanganaCrimeNews } from '../integrations/externalServices';
import { syncLiveNewsAndExtractThefts } from '../services/newsIngestionService';
import { sendError, sendSuccess } from '../utils/formatters';

const router = Router();
router.use(authenticate);

router.get('/sources', requirePermission('news:read'), asyncHandler(async (_req, res) => {
  if (dataStore.prisma) {
    const records = await dataStore.prisma.newsArticle.findMany({ select: { sourceName: true }, distinct: ['sourceName'] });
    return sendSuccess(res, {
      sources: records.map((record) => record.sourceName),
      disclaimer: 'News articles are public/demo media reports and are never automatically treated as verified police incidents.',
    });
  }
  const sources = Array.from(new Set(dataStore.getState().newsArticles.map((n) => n.sourceName)));
  return sendSuccess(res, {
    sources,
    disclaimer: 'News articles are public/demo media reports and are never automatically treated as verified police incidents.',
  });
}));

router.get('/', requirePermission('news:read'), asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const district = typeof req.query.district === 'string' ? req.query.district : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const trustLevel = typeof req.query.trustLevel === 'string' ? req.query.trustLevel : '';

  if (dataStore.prisma) {
    const filters: Prisma.NewsArticleWhereInput[] = [];
    if (search) {
      filters.push({
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { summary: { contains: search, mode: 'insensitive' } },
          { locality: { contains: search, mode: 'insensitive' } },
          { sourceName: { contains: search, mode: 'insensitive' } },
        ],
      });
    }
    if (district && district !== 'ALL') {
      filters.push({
        OR: [
          { districtId: district },
          { districtLabel: { equals: district, mode: 'insensitive' } },
          { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
        ],
      });
    }
    if (category && category !== 'ALL') {
      filters.push({
        OR: [
          { categoryId: category },
          { categoryLabel: { equals: category, mode: 'insensitive' } },
          { category: { is: { name: { equals: category, mode: 'insensitive' } } } },
        ],
      });
    }
    if (trustLevel && trustLevel !== 'ALL') filters.push({ trustLevel });

    const records = await dataStore.prisma.newsArticle.findMany({
      where: { AND: filters },
      include: newsArticleLabels,
      orderBy: { publishedAt: 'desc' },
    });
    const items = records.map(toNewsArticleRecord);
    return sendSuccess(res, items, { total: items.length });
  }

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
}));

router.get('/events', requirePermission('news:read'), asyncHandler(async (req, res) => {
  if (!dataStore.prisma) return sendSuccess(res, [], { total: 0 });

  const district = typeof req.query.district === 'string' ? req.query.district : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const filters: Prisma.CrimeEventClusterWhereInput[] = [];
  if (district && district !== 'ALL') {
    filters.push({
      OR: [
        { districtId: district },
        { districtLabel: { equals: district, mode: 'insensitive' } },
        { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
      ],
    });
  }
  if (category && category !== 'ALL') {
    filters.push({
      OR: [
        { categoryId: category },
        { categoryLabel: { equals: category, mode: 'insensitive' } },
        { category: { is: { name: { equals: category, mode: 'insensitive' } } } },
      ],
    });
  }
  const records = await dataStore.prisma.crimeEventCluster.findMany({
    where: { AND: filters },
    include: {
      district: { select: { name: true } },
      geography: { select: { name: true } },
      category: { select: { name: true } },
      _count: { select: { articles: true } },
    },
    orderBy: { firstPublishedAt: 'desc' },
  });
  const items = records.map((event) => ({
    id: event.id,
    sourceNamespace: event.sourceNamespace,
    sourceClusterId: event.sourceClusterId,
    firstPublishedAt: event.firstPublishedAt.toISOString(),
    lastPublishedAt: event.lastPublishedAt.toISOString(),
    datePrecision: event.datePrecision,
    categoryLabel: event.category?.name ?? event.categoryLabel,
    stateCode: event.stateCode,
    districtLabel: event.district?.name ?? event.districtLabel,
    geography: event.geography?.name,
    locality: event.locality,
    victimGroup: event.victimGroup,
    sourceArticleCount: event.sourceArticleCount,
    linkedArticleCount: event._count.articles,
    sourcePublisherCount: event.sourcePublisherCount,
    publishers: event.publishers,
    exampleUrl: event.exampleUrl,
    isDemo: event.isDemo,
  }));
  return sendSuccess(res, items, { total: items.length });
}));

router.get('/:id', requirePermission('news:read'), asyncHandler(async (req, res) => {
  const articleId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!articleId) return sendError(res, 404, 'NOT_FOUND', 'News article not found');
  if (dataStore.prisma) {
    const record = await dataStore.prisma.newsArticle.findUnique({
      where: { id: articleId },
      include: newsArticleLabels,
    });
    if (!record) return sendError(res, 404, 'NOT_FOUND', 'News article not found');
    return sendSuccess(res, toNewsArticleRecord(record));
  }
  const article = dataStore.getState().newsArticles.find((n) => n.id === articleId);
  if (!article) return sendError(res, 404, 'NOT_FOUND', 'News article not found');
  return sendSuccess(res, article);
}));

router.post('/sync', requirePermission('news:sync'), asyncHandler(async (req, res) => {
  if (!dataStore.prisma) {
    const syncResult = await syncLiveNewsAndExtractThefts();
    dataStore.addAuditLog({
      userId: req.user?.id,
      userName: req.user?.fullName,
      action: 'NEWS_SYNC_TRIGGERED',
      entityType: 'NEWS',
      details: syncResult as unknown as Record<string, unknown>,
      ipAddress: req.ip,
    });
    return sendSuccess(res, syncResult);
  }

  const state = dataStore.getState();
  const [existingHashes, districtLookup, categoryLookup] = dataStore.prisma
    ? await Promise.all([
      dataStore.prisma.newsArticle.findMany({ select: { contentHash: true } }).then((rows) => new Set(rows.map((article) => article.contentHash))),
      dataStore.prisma.district.findMany({ select: { id: true, name: true } }),
      dataStore.prisma.crimeCategory.findMany({ select: { id: true, name: true } }),
    ])
    : [
      new Set(state.newsArticles.map((article) => article.contentHash)),
      state.districts,
      state.categories,
    ];
  const { articles, result } = await syncTelanganaCrimeNews(existingHashes, districtLookup, categoryLookup);

  if (dataStore.prisma && articles.length > 0) {
    const created = await dataStore.prisma.newsArticle.createMany({
      data: articles.map((article) => ({
        id: article.id,
        externalId: article.externalId ?? null,
        title: article.title,
        summary: article.summary,
        url: article.url,
        sourceName: article.sourceName,
        publishedAt: new Date(article.publishedAt),
        districtId: article.districtId ?? null,
        districtLabel: article.districtLabel ?? article.districtName ?? null,
        stateCode: article.stateCode ?? null,
        stateBasis: article.stateBasis ?? null,
        locality: article.locality ?? null,
        categoryId: article.categoryId ?? null,
        categoryLabel: article.categoryLabel ?? article.categoryName ?? null,
        relevanceScore: article.relevanceScore,
        trustLevel: article.trustLevel,
        isCorroborated: article.isCorroborated,
        linkedIncidentId: article.linkedIncidentId ?? null,
        contentHash: article.contentHash,
        isDemo: article.isDemo,
      })),
      skipDuplicates: true,
    });
    result.insertedCount = created.count;
    result.deduplicatedCount += articles.length - created.count;
  } else if (articles.length > 0) {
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
}));

router.post('/:id/corroborate', requirePermission('incidents:verify'), asyncHandler(async (req, res) => {
  const articleId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!articleId) return sendError(res, 404, 'NOT_FOUND', 'News article not found');
  if (dataStore.prisma) {
    const record = await dataStore.prisma.newsArticle.update({
      where: { id: articleId },
      data: { isCorroborated: true },
      include: newsArticleLabels,
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return null;
      throw error;
    });
    if (!record) return sendError(res, 404, 'NOT_FOUND', 'News article not found');
    return sendSuccess(res, toNewsArticleRecord(record));
  }
  const state = dataStore.getState();
  const article = state.newsArticles.find((n) => n.id === articleId);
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
}));

export default router;
