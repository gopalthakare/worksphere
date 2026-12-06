import { Router } from 'express';

export interface DatabaseHealthCheck {
  check(): Promise<void>;
}

export function createHealthRouter(database: DatabaseHealthCheck): Router {
  const router = Router();

  // Liveness: proves the Node.js process and Express router are responding.
  // It intentionally does not depend on PostgreSQL.
  router.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'worksphere-api',
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness: only report ready when the database can answer a simple query.
  router.get('/ready', async (_req, res) => {
    try {
      await database.check();
      res.status(200).json({
        status: 'ready',
        service: 'worksphere-api',
        dependencies: { postgres: 'connected' },
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'not_ready',
        service: 'worksphere-api',
        dependencies: { postgres: 'unavailable' },
        timestamp: new Date().toISOString(),
      });
    }
  });

  return router;
}
