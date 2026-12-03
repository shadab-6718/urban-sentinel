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
import { dataStore } from './repositories/dataStore';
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
import publicRoutes from './routes/public.routes';
import citizenRoutes from './routes/citizen.routes';
import adminCitizenReportsRoutes from './routes/adminCitizenReports.routes';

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
  app.use(express.json({ limit: '5mb' }));

  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  if (env.NODE_ENV !== 'test') {
    const authLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 40,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Please try again later.' },
      },
    });
    app.use('/api/v1/auth/login', authLimiter);
    app.use('/api/v1/auth/register', authLimiter);
  }

  app.use((req, _res, next) => {
    logger.debug('HTTP Request', { method: req.method, path: req.path });
    next();
  });

  app.get('/health', async (_req, res) => {
    const storeMode = env.isLocalStore ? 'LOCAL_DEMO_STORE' : 'POSTGRES_POSTGIS';
    let postgisVersion: string | null = null;
    if (!env.isLocalStore) {
      if (!dataStore.prisma) {
        return res.status(503).json({
          status: 'unavailable',
          service: 'urban-sentinel-api',
          storeMode,
          timestamp: new Date().toISOString(),
        });
      }
      try {
        const result = await dataStore.prisma.$queryRaw<Array<{ version: string }>>`
          SELECT postgis_full_version() AS version
        `;
        postgisVersion = result[0]?.version ?? null;
        if (!postgisVersion) throw new Error('PostGIS version query returned no result.');
      } catch (error: unknown) {
        const errorCode = typeof error === 'object' && error !== null && 'code' in error
          ? String(error.code)
          : 'UNKNOWN';
        logger.error('PostgreSQL/PostGIS readiness check failed', { errorCode });
        return res.status(503).json({
          status: 'unavailable',
          service: 'urban-sentinel-api',
          storeMode,
          timestamp: new Date().toISOString(),
        });
      }
    }

    res.json({
      status: 'ok',
      service: 'urban-sentinel-api',
      timezone: 'Asia/Kolkata',
      storeMode,
      database: env.isLocalStore ? 'not_configured' : 'connected',
      postgisVersion,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get('/api/openapi.json', (_req, res) => res.json(openApiSpec));

  const apiV1 = express.Router();
  apiV1.use('/auth', authRoutes);
  apiV1.use('/public', publicRoutes);
  apiV1.use('/citizen', citizenRoutes);
  apiV1.use('/admin/citizen-reports', adminCitizenReportsRoutes);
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
