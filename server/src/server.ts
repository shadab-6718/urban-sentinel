import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { initSocketServer } from './sockets/socketServer';
import { startBackgroundJobs } from './jobs/scheduler';

const app = createApp();
const server = http.createServer(app);

initSocketServer(server);
const stopJobs = startBackgroundJobs();

server.listen(env.PORT, () => {
  logger.info(`URBAN SENTINEL API listening on http://localhost:${env.PORT}`, {
    env: env.NODE_ENV,
    storeMode: env.isLocalStore ? 'LOCAL_DEMO_STORE' : 'POSTGRES_POSTGIS',
    docs: `http://localhost:${env.PORT}/api/docs`,
  });
});

process.on('SIGTERM', () => {
  stopJobs();
  server.close(() => process.exit(0));
});
