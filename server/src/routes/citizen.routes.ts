import crypto from 'crypto';
import { CitizenReportStatus, Prisma } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { dataStore } from '../repositories/dataStore';
import { emitRealtimeEvent } from '../sockets/socketServer';
import { sendError, sendSuccess } from '../utils/formatters';
import { createCitizenReportSchema } from '../validators/schemas';

const router = Router();
router.use(authenticate);

function normalizeEvidence(
  files: Array<{ fileName: string; fileType: string; sizeBytes?: number; dataUrl?: string }> | undefined
) {
  if (!files || files.length === 0) return [];
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
  return files
    .filter((file) => allowedTypes.has(file.fileType.toLowerCase()))
    .slice(0, 3)
    .map((file) => ({
      fileName: file.fileName.trim(),
      fileType: file.fileType.toLowerCase(),
      sizeBytes: file.sizeBytes ?? (file.dataUrl ? Buffer.byteLength(file.dataUrl, 'utf8') : 0),
      dataUrl: file.dataUrl && file.dataUrl.startsWith('data:') ? file.dataUrl : undefined,
      uploadedAt: new Date().toISOString(),
    }));
}

function toCitizenReportDto(report: {
  id: string;
  reportCode: string;
  reporterId: string;
  categoryId: string;
  category: { name: string };
  title: string;
  description: string;
  incidentAt: Date;
  districtId: string | null;
  district: { name: string } | null;
  locality: string;
  latitude: number | null;
  longitude: number | null;
  contactPhone: string | null;
  contactEmail: string | null;
  evidenceFiles: Prisma.JsonValue | null;
  status: CitizenReportStatus;
  adminNotes: string | null;
  reviewedAt: Date | null;
  promotedIncidentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  reviews?: Array<{
    id: string;
    previousStatus: CitizenReportStatus;
    newStatus: CitizenReportStatus;
    notes: string;
    createdAt: Date;
    reviewer: { fullName: string };
  }>;
}) {
  return {
    id: report.id,
    reportCode: report.reportCode,
    reporterId: report.reporterId,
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
    reviewedAt: report.reviewedAt?.toISOString() ?? null,
    promotedIncidentId: report.promotedIncidentId,
    reviews: report.reviews?.map((rev) => ({
      id: rev.id,
      previousStatus: rev.previousStatus,
      newStatus: rev.newStatus,
      notes: rev.notes,
      reviewerRole: 'Authorized Reviewer',
      createdAt: rev.createdAt.toISOString(),
    })),
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
  };
}

router.post(
  '/reports',
  requirePermission('citizen:reports:create'),
  validateBody(createCitizenReportSchema),
  asyncHandler(async (req, res) => {
    if (!dataStore.prisma) {
      return sendError(res, 503, 'DB_UNAVAILABLE', 'Database persistence is required for citizen incident reports.');
    }

    const body = req.body as {
      categoryId: string;
      title: string;
      description: string;
      incidentAt: string;
      districtId?: string | null;
      locality: string;
      latitude?: number | null;
      longitude?: number | null;
      contactPhone?: string | null;
      contactEmail?: string | null;
      evidenceFiles?: Array<{ fileName: string; fileType: string; sizeBytes?: number; dataUrl?: string }>;
    };

    const category = await dataStore.prisma.crimeCategory.findFirst({
      where: {
        OR: [
          { id: body.categoryId },
          { name: { equals: body.categoryId, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true },
    });
    if (!category) {
      return sendError(res, 400, 'INVALID_CATEGORY', 'Selected incident category does not exist.');
    }

    let districtId: string | null = null;
    if (body.districtId && body.districtId !== 'UNSPECIFIED') {
      const district = await dataStore.prisma.district.findFirst({
        where: {
          OR: [
            { id: body.districtId },
            { name: { equals: body.districtId, mode: 'insensitive' } },
          ],
        },
        select: { id: true },
      });
      if (!district) {
        return sendError(res, 400, 'INVALID_DISTRICT', 'Selected Telangana district does not exist.');
      }
      districtId = district.id;
    }

    const incidentAt = new Date(body.incidentAt);
    const evidence = normalizeEvidence(body.evidenceFiles);

    // Check for potential duplicate submission within 48 hours in same category & locality
    const windowStart = new Date(incidentAt.getTime() - 48 * 3600_000);
    const windowEnd = new Date(incidentAt.getTime() + 48 * 3600_000);
    const potentialDuplicate = await dataStore.prisma.citizenReport.findFirst({
      where: {
        categoryId: category.id,
        ...(districtId ? { districtId } : {}),
        locality: { equals: body.locality.trim(), mode: 'insensitive' },
        incidentAt: { gte: windowStart, lte: windowEnd },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });

    const reportCode = `CR-TS-${incidentAt.getUTCFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

    const created = await dataStore.prisma.$transaction(async (tx) => {
      const report = await tx.citizenReport.create({
        data: {
          reportCode,
          reporterId: req.user!.id,
          categoryId: category.id,
          title: body.title.trim(),
          description: body.description.trim(),
          incidentAt,
          districtId,
          locality: body.locality.trim(),
          latitude: body.latitude ?? null,
          longitude: body.longitude ?? null,
          contactPhone: body.contactPhone?.trim() || req.user!.phone || null,
          contactEmail: body.contactEmail?.trim() || req.user!.email,
          evidenceFiles: evidence as unknown as Prisma.InputJsonValue,
          status: 'SUBMITTED',
          duplicateOfId: potentialDuplicate?.id ?? null,
        },
        include: {
          category: { select: { name: true } },
          district: { select: { name: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'CITIZEN_REPORT_SUBMITTED',
          entityType: 'CITIZEN_REPORT',
          entityId: report.id,
          details: {
            reportCode: report.reportCode,
            category: category.name,
            locality: report.locality,
            potentialDuplicateId: potentialDuplicate?.id ?? null,
          },
          ipAddress: req.ip,
        },
      });

      const notification = await tx.notification.create({
        data: {
          userId: null,
          type: 'CITIZEN_REPORT_SUBMITTED',
          priority: 'NORMAL',
          title: `New Citizen Report ${report.reportCode}`,
          message: `${category.name} reported at ${report.locality}. Pending administrator review.`,
          relatedEntityType: 'CITIZEN_REPORT',
          relatedEntityId: report.id,
        },
      });

      return { report, notification };
    });

    emitRealtimeEvent('notification:created', {
      ...created.notification,
      createdAt: created.notification.createdAt.toISOString(),
    });

    return sendSuccess(
      res,
      toCitizenReportDto(created.report),
      {
        notice: 'Report submitted for administrator review. Citizen submissions do not automatically modify official crime statistics.',
      },
      201
    );
  })
);

router.get(
  '/reports',
  requirePermission('citizen:reports:read_own'),
  asyncHandler(async (req, res) => {
    if (!dataStore.prisma) {
      return sendSuccess(res, [], { page: 1, limit: 20, total: 0, totalPages: 1 });
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const validStatuses = new Set<string>(['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'RESOLVED']);

    const where: Prisma.CitizenReportWhereInput = {
      reporterId: req.user!.id,
      ...(status && status !== 'ALL' && validStatuses.has(status)
        ? { status: status as CitizenReportStatus }
        : {}),
    };

    const [reports, total] = await dataStore.prisma.$transaction([
      dataStore.prisma.citizenReport.findMany({
        where,
        include: {
          category: { select: { name: true } },
          district: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      dataStore.prisma.citizenReport.count({ where }),
    ]);

    return sendSuccess(
      res,
      reports.map(toCitizenReportDto),
      {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      }
    );
  })
);

router.get(
  '/reports/:id',
  requirePermission('citizen:reports:read_own'),
  asyncHandler(async (req, res) => {
    if (!dataStore.prisma) {
      return sendError(res, 404, 'NOT_FOUND', 'Report not found');
    }
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const report = await dataStore.prisma.citizenReport.findFirst({
      where: { OR: [{ id }, { reportCode: id }] },
      include: {
        category: { select: { name: true } },
        district: { select: { name: true } },
        reviews: {
          include: { reviewer: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!report) {
      return sendError(res, 404, 'NOT_FOUND', 'Report not found');
    }
    if (report.reporterId !== req.user!.id) {
      return sendError(res, 403, 'FORBIDDEN', 'You are not authorized to access another citizen\'s private report.');
    }
    return sendSuccess(res, toCitizenReportDto(report));
  })
);

export default router;
