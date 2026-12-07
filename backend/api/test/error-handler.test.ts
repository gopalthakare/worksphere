import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { ApiError } from '../src/middleware/api-error';
import { errorHandler } from '../src/middleware/error-handler';

async function withServer(callback: (baseUrl: string) => Promise<void>): Promise<void> {
  const app = express();
  app.use((_req, res, next) => { res.locals.requestId = 'worksphere-conflict-test'; next(); });
  app.get('/conflict', (_req, _res, next) => {
    next(new ApiError(409, 'TASK_VERSION_CONFLICT', 'The task changed.', undefined, { id: 'task-1', version: 2 }));
  });
  app.use(errorHandler);

  const server: Server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  try { await callback(`http://127.0.0.1:${address.port}`); }
  finally { server.close(); await once(server, 'close'); }
}

test('conflict responses expose the current task for client-side reconciliation', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/conflict`);
    const body = await response.json() as { error: { code: string }; current: { id: string; version: number } };
    assert.equal(response.status, 409);
    assert.equal(body.error.code, 'TASK_VERSION_CONFLICT');
    assert.deepEqual(body.current, { id: 'task-1', version: 2 });
  });
});
