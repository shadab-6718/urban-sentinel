import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { logger } from './config/logger';
import { openApiSpec } from './config/openapi';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth.routes';
import dashboardRoutes from './routes/dashboard.routes';
import incidentsRoutes from './routes/incidents.routes';
import geoRoutes from './routes/geo.routes';
import analyticsRoutes from './routes/analytics.routes';
import newsRoutes from './routes/news.routes';
import alertsRoutes from './routes/alerts.routes';
import verificationRoutes from './routes/verification.routes';
import statisticsRoutes from './routes/statistics.routes';
import systemRoutes from './routes/system.routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));

  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.use((req, _res, next) => {
    logger.debug('HTTP Request', { method: req.method, path: req.path });
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'urban-sentinel-api',
      timezone: 'Asia/Kolkata',
      storeMode: env.isLocalStore ? 'LOCAL_DEMO_STORE' : 'POSTGRES_POSTGIS',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get('/api/openapi.json', (_req, res) => res.json(openApiSpec));

  const apiV1 = express.Router();
  apiV1.use('/auth', authRoutes);
  apiV1.use('/dashboard', dashboardRoutes);
  apiV1.use('/incidents', incidentsRoutes);
  apiV1.use('/geo', geoRoutes);
  apiV1.use('/analytics', analyticsRoutes);
  apiV1.use('/news', newsRoutes);
  apiV1.use('/alerts', alertsRoutes);
  apiV1.use('/verification', verificationRoutes);
  apiV1.use('/statistics', statisticsRoutes);
  apiV1.use('/', systemRoutes);

  app.use('/api/v1', apiV1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp();
