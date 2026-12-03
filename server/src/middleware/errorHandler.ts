import { NextFunction, Request, Response } from 'express';
import { logger } from '../config/logger';
import { sendError } from '../utils/formatters';

export function notFoundHandler(req: Request, res: Response) {
  return sendError(res, 404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`);
}

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction) {
  logger.error('Unhandled server error', {
    method: req.method,
    path: req.path,
    errorName: err.name,
    errorCode: 'code' in err && typeof err.code === 'string' ? err.code : 'UNKNOWN',
  });
  return sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected server error occurred');
}
