import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { incidentLabels, toIncidentRecord } from '../repositories/databaseRecords';
import { dataStore } from '../repositories/dataStore';
import { findDatabaseIncident } from '../repositories/incidentsRepository';
import { emitRealtimeEvent } from '../sockets/socketServer';
import { sendError, sendSuccess } from '../utils/formatters';
import { verificationReviewSchema } from '../validators/schemas';

const router = Router();
router.use(authenticate);

router.get('/queue', requirePermission('incidents:read'), asyncHandler(async (_req, res) => {
  if (dataStore.prisma) {
    const records = await dataStore.prisma.incident.findMany({
      where: { verificationStatus: { in: ['PENDING', 'UNDER_REVIEW', 'FLAGGED'] } },
      include: incidentLabels,
      orderBy: { reportedAt: 'desc' },
    });
    const queue = records.map(toIncidentRecord);
    return sendSuccess(res, queue, { total: queue.length });
  }
  const queue = dataStore
    .getState()
    .incidents.filter((i) => i.verificationStatus === 'PENDING' || i.verificationStatus === 'UNDER_REVIEW' || i.verificationStatus === 'FLAGGED');
  return sendSuccess(res, queue, { total: queue.length });
}));

router.get('/history', requirePermission('incidents:read'), asyncHandler(async (_req, res) => {
  if (dataStore.prisma) {
    const records = await dataStore.prisma.incidentVerification.findMany({
      include: { reviewer: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return sendSuccess(res, records.map((record) => ({
      id: record.id,
      incidentId: record.incidentId,
      reviewerId: record.reviewerId,
      reviewerName: record.reviewer.fullName,
      previousStatus: record.previousStatus,
      newStatus: record.newStatus,
      notes: record.notes,
      evidenceChecked: record.evidenceChecked,
      sourceValidated: record.sourceValidated,
      createdAt: record.createdAt.toISOString(),
    })));
  }
  return sendSuccess(res, dataStore.getState().verifications);
}));

async function handleReview(req: import('express').Request, res: import('express').Response) {
  if (dataStore.prisma) {
    const identifier = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!identifier) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');
    const incident = await findDatabaseIncident(dataStore.prisma, identifier);
    if (!incident) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');
    const reviewer = await dataStore.prisma.user.findFirst({
      where: { OR: [{ id: req.user!.id }, { supabaseAuthId: req.user!.id }] },
      select: { id: true, fullName: true },
    });
    if (!reviewer) return sendError(res, 403, 'DB_USER_NOT_FOUND', 'Reviewer account is not available in the database');

    const reviewed = await dataStore.prisma.$transaction(async (transaction) => {
      const changed = await transaction.incident.updateMany({
        where: { id: incident.id, verificationStatus: incident.verificationStatus },
        data: { verificationStatus: req.body.status, updatedAt: new Date() },
      });
      if (changed.count !== 1) return null;
      const updatedRecord = await transaction.incident.findUnique({
        where: { id: incident.id },
        include: incidentLabels,
      });
      if (!updatedRecord) return null;
      const verification = await transaction.incidentVerification.create({
        data: {
          id: `ver-${crypto.randomUUID()}`,
          incidentId: incident.id,
          reviewerId: reviewer.id,
          previousStatus: incident.verificationStatus,
          newStatus: req.body.status,
          notes: req.body.notes,
          evidenceChecked: req.body.evidenceChecked ?? true,
          sourceValidated: req.body.sourceValidated ?? false,
        },
        include: { reviewer: { select: { fullName: true } } },
      });
      const details: Prisma.InputJsonValue = {
        previousStatus: incident.verificationStatus,
        newStatus: req.body.status,
        notes: req.body.notes,
      };
      await transaction.auditLog.create({
        data: {
          userId: reviewer.id,
          action: 'INCIDENT_VERIFICATION_REVIEWED',
          entityType: 'INCIDENT',
          entityId: incident.id,
          details,
          ipAddress: req.ip,
        },
      });
      const notification = await transaction.notification.create({
        data: {
          id: `notif-${crypto.randomUUID()}`,
          type: 'VERIFICATION_COMPLETED',
          priority: 'NORMAL',
          title: `Incident ${incident.incidentCode} marked ${req.body.status}`,
          message: `Reviewed by ${reviewer.fullName}: ${req.body.notes}`,
          relatedEntityType: 'INCIDENT',
          relatedEntityId: incident.id,
        },
      });
      return { updatedRecord, verification, notification };
    });
    if (!reviewed) return sendError(res, 409, 'STATUS_CONFLICT', 'Incident status changed during review; reload and retry');

    const updatedIncident = toIncidentRecord(reviewed.updatedRecord);
    const verificationRecord = {
      id: reviewed.verification.id,
      incidentId: reviewed.verification.incidentId,
      reviewerId: reviewed.verification.reviewerId,
      reviewerName: reviewed.verification.reviewer.fullName,
      previousStatus: reviewed.verification.previousStatus,
      newStatus: reviewed.verification.newStatus,
      notes: reviewed.verification.notes,
      evidenceChecked: reviewed.verification.evidenceChecked,
      sourceValidated: reviewed.verification.sourceValidated,
      createdAt: reviewed.verification.createdAt.toISOString(),
    };
    const localIndex = dataStore.getState().incidents.findIndex((item) => item.id === updatedIncident.id);
    if (localIndex >= 0) dataStore.getState().incidents[localIndex] = updatedIncident;
    else dataStore.getState().incidents.unshift(updatedIncident);
    emitRealtimeEvent('incident:verified', { incident: updatedIncident, verification: verificationRecord });
    emitRealtimeEvent('notification:created', {
      ...reviewed.notification,
      createdAt: reviewed.notification.createdAt.toISOString(),
    });
    return sendSuccess(res, { incident: updatedIncident, verification: verificationRecord });
  }

  const state = dataStore.getState();
  const inc = state.incidents.find((i) => i.id === req.params.id || i.incidentCode === req.params.id);
  if (!inc) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');

  const prev = inc.verificationStatus;
  inc.verificationStatus = req.body.status;
  inc.updatedAt = new Date().toISOString();

  const record = {
    id: `ver-${crypto.randomUUID().slice(0, 8)}`,
    incidentId: inc.id,
    reviewerId: req.user!.id,
    reviewerName: req.user!.fullName,
    previousStatus: prev,
    newStatus: req.body.status,
    notes: req.body.notes,
    evidenceChecked: req.body.evidenceChecked ?? true,
    sourceValidated: req.body.sourceValidated ?? false,
    createdAt: new Date().toISOString(),
  };
  state.verifications.unshift(record);

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'INCIDENT_VERIFICATION_REVIEWED',
    entityType: 'INCIDENT',
    entityId: inc.id,
    details: { previousStatus: prev, newStatus: inc.verificationStatus, notes: req.body.notes },
    ipAddress: req.ip,
  });

  const notif = dataStore.addNotification({
    userId: null,
    type: 'VERIFICATION_COMPLETED',
    priority: 'NORMAL',
    title: `Incident ${inc.incidentCode} marked ${inc.verificationStatus}`,
    message: `Reviewed by ${req.user!.fullName}: ${req.body.notes}`,
    relatedEntityType: 'INCIDENT',
    relatedEntityId: inc.id,
  });

  emitRealtimeEvent('incident:verified', { incident: inc, verification: record });
  emitRealtimeEvent('notification:created', notif);

  return sendSuccess(res, { incident: inc, verification: record });
}

router.post('/:id/review', requirePermission('incidents:verify'), validateBody(verificationReviewSchema), asyncHandler(handleReview));
router.patch('/:id/status', requirePermission('incidents:verify'), validateBody(verificationReviewSchema), asyncHandler(handleReview));

export default router;
