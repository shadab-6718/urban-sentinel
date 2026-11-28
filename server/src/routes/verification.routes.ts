import crypto from 'crypto';
import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { dataStore } from '../repositories/dataStore';
import { emitRealtimeEvent } from '../sockets/socketServer';
import { sendError, sendSuccess } from '../utils/formatters';
import { verificationReviewSchema } from '../validators/schemas';

const router = Router();
router.use(authenticate);

router.get('/queue', requirePermission('incidents:read'), (_req, res) => {
  const queue = dataStore
    .getState()
    .incidents.filter((i) => i.verificationStatus === 'PENDING' || i.verificationStatus === 'UNDER_REVIEW' || i.verificationStatus === 'FLAGGED');
  return sendSuccess(res, queue, { total: queue.length });
});

router.get('/history', requirePermission('incidents:read'), (_req, res) => {
  return sendSuccess(res, dataStore.getState().verifications);
});

function handleReview(req: import('express').Request, res: import('express').Response) {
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

router.post('/:id/review', requirePermission('incidents:verify'), validateBody(verificationReviewSchema), handleReview);
router.patch('/:id/status', requirePermission('incidents:verify'), validateBody(verificationReviewSchema), handleReview);

export default router;
