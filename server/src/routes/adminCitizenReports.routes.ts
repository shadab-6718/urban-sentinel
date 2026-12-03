import crypto from 'crypto';
import { CitizenReportStatus, Prisma } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { dataStore } from '../repositories/dataStore';
import { emitRealtimeEvent } from '../sockets/socketServer';
import { sendError, sendSuccess } from '../utils/formatters';
import { reviewCitizenReportSchema } from '../validators/schemas';

const router = Router();
router.use(authenticate);

function routeId(val: string | string[]): string {
  return Array.isArray(val) ? val[0] ?? '' : val;
}

router.get(
  '/',
  requirePermission('citizen_reports:read'),
  asyncHandler(async (req, res) => {
    if (!dataStore.prisma) {
      return sendSuccess(res, [], { page: 1, limit: 20, total: 0, totalPages: 1 });
    }
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const validStatuses = new Set(['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'RESOLVED']);
    const filters: Prisma.CitizenReportWhereInput[] = [];

    if (status && status !== 'ALL') {
      filters.push(validStatuses.has(status) ? { status: status as CitizenReportStatus } : { id: '__none__' });
    }
    if (district && district !== 'ALL') {
      filters.push({
        OR: [
          { districtId: district },
          { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
        ],
      });
    }
    if (search) {
      filters.push({
        OR: [
          { reportCode: { contains: search, mode: 'insensitive' } },
          { title: { contains: search, mode: 'insensitive' } },
          { locality: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.CitizenReportWhereInput = filters.length ? { AND: filters } : {};
    const [reports, total, statusCounts] = await dataStore.prisma.$transaction([
      dataStore.prisma.citizenReport.findMany({
        where,
        include: {
          reporter: { select: { id: true, fullName: true, email: true, phone: true } },
          category: { select: { id: true, name: true } },
          district: { select: { id: true, name: true, code: true } },
          reviewedBy: { select: { id: true, fullName: true } },
          duplicateOf: { select: { id: true, reportCode: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      dataStore.prisma.citizenReport.count({ where }),
      dataStore.prisma.citizenReport.groupBy({
        by: ['status'],
        orderBy: { status: 'asc' },
        _count: { _all: true },
      }),
    ]);

    const items = reports.map((r) => ({
      id: r.id,
      reportCode: r.reportCode,
      reporterId: r.reporterId,
      reporterName: r.reporter.fullName,
      reporterEmail: r.reporter.email,
      categoryId: r.categoryId,
      categoryName: r.category.name,
      title: r.title,
      description: r.description,
      incidentAt: r.incidentAt.toISOString(),
      districtId: r.districtId,
      districtName: r.district?.name ?? null,
      locality: r.locality,
      latitude: r.latitude,
      longitude: r.longitude,
      contactPhone: r.contactPhone,
      contactEmail: r.contactEmail,
      evidenceFiles: Array.isArray(r.evidenceFiles) ? r.evidenceFiles : [],
      status: r.status,
      adminNotes: r.adminNotes,
      reviewedByName: r.reviewedBy?.fullName ?? null,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      duplicateOf: r.duplicateOf,
      promotedIncidentId: r.promotedIncidentId,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));

    return sendSuccess(
      res,
      items,
      {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        countsByStatus: Object.fromEntries(statusCounts.map((s) => [s.status, (s._count as { _all: number })._all])),
      }
    );
  })
);

router.get(
  '/:id',
  requirePermission('citizen_reports:read'),
  asyncHandler(async (req, res) => {
    if (!dataStore.prisma) {
      return sendError(res, 404, 'NOT_FOUND', 'Report not found');
    }
    const id = routeId(req.params.id);
    const report = await dataStore.prisma.citizenReport.findFirst({
      where: { OR: [{ id }, { reportCode: id }] },
      include: {
        reporter: { select: { id: true, fullName: true, email: true, phone: true } },
        category: { select: { id: true, name: true } },
        district: { select: { id: true, name: true, code: true } },
        reviewedBy: { select: { id: true, fullName: true } },
        duplicateOf: { select: { id: true, reportCode: true, title: true } },
        reviews: {
          include: { reviewer: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!report) return sendError(res, 404, 'NOT_FOUND', 'Citizen report not found');

    const windowStart = new Date(report.incidentAt.getTime() - 72 * 3600_000);
    const windowEnd = new Date(report.incidentAt.getTime() + 72 * 3600_000);
    const potentialDuplicates = await dataStore.prisma.citizenReport.findMany({
      where: {
        id: { not: report.id },
        categoryId: report.categoryId,
        ...(report.districtId ? { districtId: report.districtId } : {}),
        incidentAt: { gte: windowStart, lte: windowEnd },
      },
      select: {
        id: true,
        reportCode: true,
        title: true,
        locality: true,
        status: true,
        incidentAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    return sendSuccess(res, {
      id: report.id,
      reportCode: report.reportCode,
      reporterName: report.reporter.fullName,
      reporterEmail: report.reporter.email,
      categoryId: report.categoryId,
      categoryName: report.category.name,
      title: report.title,
      description: report.description,
      incidentAt: report.incidentAt.toISOString(),
      districtId: report.districtId,
      districtName: report.district?.name ?? null,
      locality: report.locality,
      latitude: report.latitude,
      longitude: report.longitude,
      contactPhone: report.contactPhone,
      contactEmail: report.contactEmail,
      evidenceFiles: Array.isArray(report.evidenceFiles) ? report.evidenceFiles : [],
      status: report.status,
      adminNotes: report.adminNotes,
      reviewedByName: report.reviewedBy?.fullName ?? null,
      reviewedAt: report.reviewedAt?.toISOString() ?? null,
      duplicateOf: report.duplicateOf,
      promotedIncidentId: report.promotedIncidentId,
      reviews: report.reviews.map((rev) => ({
        id: rev.id,
        previousStatus: rev.previousStatus,
        newStatus: rev.newStatus,
        notes: rev.notes,
        reviewerName: rev.reviewer.fullName,
        createdAt: rev.createdAt.toISOString(),
      })),
      potentialDuplicates: potentialDuplicates.map((d) => ({
        ...d,
        incidentAt: d.incidentAt.toISOString(),
        createdAt: d.createdAt.toISOString(),
      })),
      createdAt: report.createdAt.toISOString(),
      updatedAt: report.updatedAt.toISOString(),
    });
  })
);

router.patch(
  '/:id/review',
  requirePermission('citizen_reports:manage'),
  validateBody(reviewCitizenReportSchema),
  asyncHandler(async (req, res) => {
    if (!dataStore.prisma) {
      return sendError(res, 503, 'DB_UNAVAILABLE', 'Database persistence is required.');
    }
    const id = routeId(req.params.id);
    const body = req.body as {
      status: 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'RESOLVED';
      notes: string;
      duplicateOfId?: string | null;
      promoteToIncident?: boolean;
    };

    const existing = await dataStore.prisma.citizenReport.findFirst({
      where: { OR: [{ id }, { reportCode: id }] },
      include: {
        category: true,
        district: true,
      },
    });
    if (!existing) return sendError(res, 404, 'NOT_FOUND', 'Citizen report not found');

    if (body.duplicateOfId) {
      if (body.duplicateOfId === existing.id) {
        return sendError(res, 400, 'INVALID_DUPLICATE', 'A report cannot be marked as a duplicate of itself.');
      }
      const targetDup = await dataStore.prisma.citizenReport.findUnique({
        where: { id: body.duplicateOfId },
        select: { id: true },
      });
      if (!targetDup) {
        return sendError(res, 400, 'INVALID_DUPLICATE', 'Duplicate reference report does not exist.');
      }
    }

    const result = await dataStore.prisma.$transaction(async (tx) => {
      let promotedIncidentId = existing.promotedIncidentId;

      // Promote ONLY when an administrator explicitly verifies and requests promotion,
      // and a valid district exists so no fabricated geography is created.
      if (body.status === 'VERIFIED' && body.promoteToIncident && !promotedIncidentId && existing.district) {
        const lat = existing.latitude ?? existing.district.centerLat;
        const lng = existing.longitude ?? existing.district.centerLng;
        const incId = `inc-${crypto.randomUUID()}`;
        const incCode = `TS-${existing.district.code}-${existing.incidentAt.getUTCFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

        const incident = await tx.incident.create({
          data: {
            id: incId,
            incidentCode: incCode,
            categoryId: existing.categoryId,
            title: existing.title,
            description: existing.description,
            incidentAt: existing.incidentAt,
            reportedAt: existing.createdAt,
            districtId: existing.district.id,
            locality: existing.locality,
            latitude: lat,
            longitude: lng,
            severity: 'MEDIUM',
            verificationStatus: 'VERIFIED',
            dataSourceType: 'OFFICIAL_VERIFIED',
            isDemo: false,
            sourceName: `Verified Citizen Report (${existing.reportCode})`,
            createdById: req.user!.id,
          },
        });
        await tx.$executeRaw`
          UPDATE "incidents"
          SET "geom" = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)
          WHERE "id" = ${incident.id}
        `;
        promotedIncidentId = incident.id;

        await tx.auditLog.create({
          data: {
            userId: req.user!.id,
            action: 'CITIZEN_REPORT_PROMOTED_TO_INCIDENT',
            entityType: 'INCIDENT',
            entityId: incident.id,
            details: { reportId: existing.id, reportCode: existing.reportCode, incidentCode: incCode },
            ipAddress: req.ip,
          },
        });
      }

      const updated = await tx.citizenReport.update({
        where: { id: existing.id },
        data: {
          status: body.status,
          adminNotes: body.notes.trim(),
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
          ...(body.duplicateOfId !== undefined ? { duplicateOfId: body.duplicateOfId || null } : {}),
          promotedIncidentId,
        },
        include: {
          reporter: { select: { id: true, fullName: true, email: true } },
          category: { select: { id: true, name: true } },
          district: { select: { id: true, name: true } },
          reviewedBy: { select: { id: true, fullName: true } },
        },
      });

      const review = await tx.citizenReportReview.create({
        data: {
          reportId: existing.id,
          reviewerId: req.user!.id,
          previousStatus: existing.status,
          newStatus: body.status,
          notes: body.notes.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'CITIZEN_REPORT_REVIEWED',
          entityType: 'CITIZEN_REPORT',
          entityId: existing.id,
          details: {
            reportCode: existing.reportCode,
            previousStatus: existing.status,
            newStatus: body.status,
            notes: body.notes.trim(),
            promotedIncidentId,
          },
          ipAddress: req.ip,
        },
      });

      const citizenNotif = await tx.notification.create({
        data: {
          userId: existing.reporterId,
          type: 'CITIZEN_REPORT_UPDATED',
          priority: 'NORMAL',
          title: `Report ${existing.reportCode} is now ${body.status.replace('_', ' ')}`,
          message: body.notes.trim(),
          relatedEntityType: 'CITIZEN_REPORT',
          relatedEntityId: existing.id,
        },
      });

      return { updated, review, citizenNotif };
    });

    emitRealtimeEvent('notification:created', {
      ...result.citizenNotif,
      createdAt: result.citizenNotif.createdAt.toISOString(),
    });

    return sendSuccess(res, {
      id: result.updated.id,
      reportCode: result.updated.reportCode,
      status: result.updated.status,
      adminNotes: result.updated.adminNotes,
      reviewedByName: result.updated.reviewedBy?.fullName ?? req.user!.fullName,
      reviewedAt: result.updated.reviewedAt?.toISOString() ?? null,
      promotedIncidentId: result.updated.promotedIncidentId,
      reviewId: result.review.id,
    });
  })
);

export default router;
