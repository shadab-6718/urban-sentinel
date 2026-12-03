import { Prisma } from '@prisma/client';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { toNewsArticleRecord, newsArticleLabels } from '../repositories/databaseRecords';
import { dataStore } from '../repositories/dataStore';
import { persistSyncedNewsArticles, syncTelanganaCrimeNews } from '../integrations/externalServices';
import { syncLiveNewsAndExtractThefts } from '../services/newsIngestionService';
import { sendError, sendSuccess } from '../utils/formatters';

const router = Router();
router.use(authenticate);

interface PageRequest {
  page: number;
  limit: number;
  skip: number;
}

function getPageRequest(req: Request, res: Response): PageRequest | null {
  const readNumber = (value: unknown, fallback: number, maximum: number): number | null => {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= maximum ? parsed : null;
  };
  const page = readNumber(req.query.page, 1, 1_000_000);
  const limit = readNumber(req.query.limit, 50, 100);
  if (page === null || limit === null) {
    sendError(res, 400, 'INVALID_PAGINATION', 'page must be 1-1000000 and limit must be 1-100.');
    return null;
  }
  return { page, limit, skip: (page - 1) * limit };
}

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
  const pagination = getPageRequest(req, res);
  if (!pagination) return;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const district = typeof req.query.district === 'string' ? req.query.district : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const trustLevel = typeof req.query.trustLevel === 'string' ? req.query.trustLevel : '';
  const geoScope = typeof req.query.geoScope === 'string' ? req.query.geoScope.trim() : '';
  const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
  const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';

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
    if (geoScope && geoScope !== 'ALL') filters.push({ geoScope });
    const publishedAt: { gte?: Date; lte?: Date } = {};
    if (from && !Number.isNaN(Date.parse(from))) publishedAt.gte = new Date(from);
    if (to && !Number.isNaN(Date.parse(to))) publishedAt.lte = new Date(to);
    if (publishedAt.gte || publishedAt.lte) filters.push({ publishedAt });

    const where: Prisma.NewsArticleWhereInput = { AND: filters };
    const [records, total] = await dataStore.prisma.$transaction([
      dataStore.prisma.newsArticle.findMany({
        where,
        include: newsArticleLabels,
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
        skip: pagination.skip,
        take: pagination.limit,
      }),
      dataStore.prisma.newsArticle.count({ where }),
    ]);
    const items = records.map(toNewsArticleRecord);
    return sendSuccess(res, items, {
      total,
      page: pagination.page,
      limit: pagination.limit,
      totalPages: Math.ceil(total / pagination.limit),
    });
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
  }).sort((left, right) =>
    Date.parse(right.publishedAt) - Date.parse(left.publishedAt) || left.id.localeCompare(right.id)
  );
  const items = filtered.slice(pagination.skip, pagination.skip + pagination.limit);

  return sendSuccess(res, items, {
    total: filtered.length,
    page: pagination.page,
    limit: pagination.limit,
    totalPages: Math.ceil(filtered.length / pagination.limit),
  });
}));

router.get('/events', requirePermission('news:read'), asyncHandler(async (req, res) => {
  const pagination = getPageRequest(req, res);
  if (!pagination) return;
  if (!dataStore.prisma) {
    return sendSuccess(res, [], {
      total: 0,
      page: pagination.page,
      limit: pagination.limit,
      totalPages: 0,
    });
  }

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
  const where: Prisma.CrimeEventClusterWhereInput = { AND: filters };
  const [records, total] = await dataStore.prisma.$transaction([
    dataStore.prisma.crimeEventCluster.findMany({
      where,
      include: {
        district: { select: { name: true } },
        geography: { select: { name: true } },
        category: { select: { name: true } },
        _count: { select: { articles: true } },
      },
      orderBy: [{ firstPublishedAt: 'desc' }, { id: 'asc' }],
      skip: pagination.skip,
      take: pagination.limit,
    }),
    dataStore.prisma.crimeEventCluster.count({ where }),
  ]);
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
  return sendSuccess(res, items, {
    total,
    page: pagination.page,
    limit: pagination.limit,
    totalPages: Math.ceil(total / pagination.limit),
  });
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
  const existingHashes = dataStore.prisma
    ? new Set((await dataStore.prisma.newsArticle.findMany({ select: { contentHash: true } })).map((article) => article.contentHash))
    : new Set(state.newsArticles.map((article) => article.contentHash));
  const { articles, result } = await syncTelanganaCrimeNews(existingHashes);

  if (dataStore.prisma && articles.length > 0) {
    result.insertedCount = await persistSyncedNewsArticles(dataStore.prisma, articles);
    result.deduplicatedCount += articles.length - result.insertedCount;
  } else if (articles.length > 0) {
    state.newsArticles.unshift(...articles);
  }

  const auditDetails = {
    provider: result.provider,
    liveConnected: result.liveConnected,
    fetchedCount: result.fetchedCount,
    insertedCount: result.insertedCount,
    deduplicatedCount: result.deduplicatedCount,
    rejectedCount: result.rejectedCount,
  };
  if (dataStore.prisma) {
    await dataStore.prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'NEWS_SYNC_TRIGGERED',
        entityType: 'NEWS',
        details: auditDetails,
        ipAddress: req.ip,
      },
    });
  } else {
    dataStore.addAuditLog({
      userId: req.user?.id,
      userName: req.user?.fullName,
      action: 'NEWS_SYNC_TRIGGERED',
      entityType: 'NEWS',
      details: auditDetails,
      ipAddress: req.ip,
    });
  }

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
