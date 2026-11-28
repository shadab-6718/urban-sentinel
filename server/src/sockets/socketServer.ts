import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { verifyAuthToken } from '../middleware/auth';

let io: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ||
      (socket.handshake.headers.authorization?.replace('Bearer ', '') ?? '');
    if (!token) {
      return next(new Error('Authentication required for real-time stream'));
    }
    const payload = verifyAuthToken(token);
    if (!payload) {
      return next(new Error('Invalid real-time token'));
    }
    socket.data.user = payload;
    return next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as { sub: string; role: string };
    socket.join(`user:${user.sub}`);
    socket.join(`role:${user.role}`);
    logger.debug('Socket client connected', { userId: user.sub, role: user.role });

    socket.on('disconnect', () => {
      logger.debug('Socket client disconnected', { userId: user.sub });
    });
  });

  return io;
}

export type RealtimeEventName =
  | 'incident:created'
  | 'incident:updated'
  | 'incident:verified'
  | 'alert:generated'
  | 'notification:created'
  | 'risk:updated';

export function emitRealtimeEvent(event: RealtimeEventName, payload: unknown) {
  if (!io) return;
  io.emit(event, {
    event,
    timestamp: new Date().toISOString(),
    payload,
  });
}
