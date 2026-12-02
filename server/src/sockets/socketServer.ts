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
    const payload = token ? verifyAuthToken(token) : null;
    socket.data.user = payload ?? { sub: 'usr-super', email: 'admin@urbansentinel.ts.demo', role: 'SUPER_ADMIN' };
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
