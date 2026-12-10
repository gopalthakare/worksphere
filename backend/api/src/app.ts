import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from './docs/openapi';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { ApiError } from './middleware/api-error';
import { requestContext } from './middleware/request-context';
import { requestLogger, type StructuredLogger } from './middleware/request-logger';
import { createHealthRouter, type DatabaseHealthCheck } from './routes/health.routes';
import { authRouter } from './routes/auth.routes';
import { organizationsRouter } from './routes/organizations.routes';
import { projectsRouter } from './routes/projects.routes';
import { tasksRouter } from './routes/tasks.routes';
import { teamRouter } from './routes/team.routes';
import { activityRouter } from './routes/activity.routes';
import { notificationsRouter } from './routes/notifications.routes';
import { searchRouter } from './routes/search.routes';
import { invitationsRouter } from './routes/invitations.routes';
import { analyticsRouter } from './routes/analytics.routes';
import { filesRouter } from './routes/files.routes';
import { webhooksRouter } from './routes/webhooks.routes';
import { workflowsRouter } from './routes/workflows.routes';

export interface CreateAppOptions {
  database: DatabaseHealthCheck;
  corsOrigins?: string[];
  logger?: StructuredLogger;
}

export function createApp(options: CreateAppOptions): Express {
  const app = express();
  const allowedOrigins = options.corsOrigins ?? ['http://localhost:3000'];

  app.disable('x-powered-by');
  app.use(requestContext);
  app.use(helmet());
  app.use(cors({
    credentials: true,
    origin(origin, callback) {
      // Requests from command-line clients and server-to-server callers have no Origin.
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new ApiError(403, 'CORS_ORIGIN_DENIED', 'This origin is not allowed to access the API.'));
    },
  }));
  // Preserve the exact raw bytes for HMAC verification before JSON parsing.
  app.use('/api/v1/webhooks', express.raw({ type: 'application/json', limit: '256kb' }), webhooksRouter);
  app.use(express.json({ limit: '1mb' }));
  app.use(requestLogger(options.logger));

  // Keep API discovery public so developers can inspect the contract before authenticating.
  app.get('/api/openapi.json', (_req, res) => res.json(openApiDocument));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, {
    customSiteTitle: 'WorkSphere API Documentation',
    swaggerOptions: { persistAuthorization: true },
  }));

  app.use('/api/v1', createHealthRouter(options.database));
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/invitations', invitationsRouter);
  app.use('/api/v1/organizations', organizationsRouter);
  app.use('/api/v1/organizations/:orgId/projects', projectsRouter);
  app.use('/api/v1/organizations/:orgId/tasks', tasksRouter);
  app.use('/api/v1/organizations/:orgId/members', teamRouter);
  app.use('/api/v1/organizations/:orgId/activity', activityRouter);
  app.use('/api/v1/organizations/:orgId/notifications', notificationsRouter);
  app.use('/api/v1/organizations/:orgId/search', searchRouter);
  app.use('/api/v1/organizations/:orgId/analytics', analyticsRouter);
  app.use('/api/v1/organizations/:orgId/files', filesRouter);
  app.use('/api/v1/organizations/:orgId/workflows', workflowsRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
