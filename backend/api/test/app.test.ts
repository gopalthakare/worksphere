
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { createApp } from '../src/app';
import { hashPassword, verifyPassword } from '../src/auth/password';
import { createAccessToken, verifyAccessToken } from '../src/auth/tokens';

async function withServer(
  app: ReturnType<typeof createApp>,
  callback: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server: Server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await callback(baseUrl);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

const silentLogger = (): void => undefined;

test('GET /api/v1/health returns liveness without querying PostgreSQL', async () => {
  let databaseChecks = 0;
  const app = createApp({
    database: { check: async () => { databaseChecks += 1; } },
    logger: silentLogger,
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`);
    const body = await response.json() as { status: string; service: string };
    assert.equal(response.status, 200);
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'worksphere-api');
    assert.equal(databaseChecks, 0);
    assert.ok(response.headers.get('x-request-id'));
  });
});

test('GET /api/v1/ready returns ready when PostgreSQL check succeeds', async () => {
  const app = createApp({
    database: { check: async () => undefined },
    logger: silentLogger,
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/ready`);
    const body = await response.json() as { status: string; dependencies: { postgres: string } };
    assert.equal(response.status, 200);
    assert.equal(body.status, 'ready');
    assert.equal(body.dependencies.postgres, 'connected');
  });
});

test('GET /api/v1/ready returns 503 when PostgreSQL check fails', async () => {
  const app = createApp({
    database: { check: async () => { throw new Error('private database details'); } },
    logger: silentLogger,
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/ready`);
    const body = await response.json() as { status: string; dependencies: { postgres: string } };
    assert.equal(response.status, 503);
    assert.equal(body.status, 'not_ready');
    assert.equal(body.dependencies.postgres, 'unavailable');
    assert.equal(JSON.stringify(body).includes('private database details'), false);
  });
});

test('unknown API routes return a consistent 404 envelope', async () => {
  const app = createApp({ database: { check: async () => undefined }, logger: silentLogger });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    const body = await response.json() as { error: { code: string; requestId: string } };
    assert.equal(response.status, 404);
    assert.equal(body.error.code, 'ROUTE_NOT_FOUND');
    assert.ok(body.error.requestId);
  });
});

test('request IDs are returned and a valid supplied ID is preserved', async () => {
  const app = createApp({ database: { check: async () => undefined }, logger: silentLogger });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'x-request-id': 'worksphere-test-123' },
    });
    assert.equal(response.headers.get('x-request-id'), 'worksphere-test-123');
  });
});

test('CORS accepts the configured Next.js origin', async () => {
  const app = createApp({
    database: { check: async () => undefined },
    corsOrigins: ['http://localhost:3000'],
    logger: silentLogger,
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { origin: 'http://localhost:3000' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:3000');
  });
});

test('CORS rejects an unconfigured browser origin', async () => {
  const app = createApp({
    database: { check: async () => undefined },
    corsOrigins: ['http://localhost:3000'],
    logger: silentLogger,
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { origin: 'https://untrusted.example' },
    });
    const body = await response.json() as { error: { code: string } };
    assert.equal(response.status, 403);
    assert.equal(body.error.code, 'CORS_ORIGIN_DENIED');
  });
});

test('POST /api/v1/auth/register rejects invalid input before reaching PostgreSQL', async () => {
  const app = createApp({ database: { check: async () => undefined }, logger: silentLogger });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email' }),
    });
    const body = await response.json() as { error: { code: string } };
    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  });
});

test('GET /api/v1/organizations requires a bearer access token', async () => {
  const app = createApp({ database: { check: async () => undefined }, logger: silentLogger });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/organizations`);
    const body = await response.json() as { error: { code: string } };
    assert.equal(response.status, 401);
    assert.equal(body.error.code, 'AUTH_REQUIRED');
  });
});

test('password hashes are salted and verify only the correct password', async () => {
  const first = await hashPassword('workSphere123');
  const second = await hashPassword('workSphere123');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('workSphere123', first), true);
  assert.equal(await verifyPassword('wrong-password', first), false);
});

test('access tokens round-trip and reject tampering', () => {
  const token = createAccessToken('00000000-0000-4000-8000-000000000001');

  assert.equal(
    verifyAccessToken(token).sub,
    '00000000-0000-4000-8000-000000000001',
  );

  const [header, payload, signature] = token.split('.');
  assert.ok(header);
  assert.ok(payload);
  assert.ok(signature);

  const changedSignature =
    `${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;

  assert.throws(() =>
    verifyAccessToken(`${header}.${payload}.${changedSignature}`),
  );
});

test('workflow routes require an authenticated organization session', async () => {
  const app = createApp({ database: { check: async () => undefined }, logger: silentLogger });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/organizations/00000000-0000-4000-8000-000000000001/workflows`);
    const body = await response.json() as { error: { code: string } };
    assert.equal(response.status, 401);
    assert.equal(body.error.code, 'AUTH_REQUIRED');
  });
});

test('oversized JSON requests return a safe 413 response', async () => {
  const app = createApp({ database: { check: async () => undefined }, logger: silentLogger });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'x'.repeat(1024 * 1024) }),
    });
    const body = await response.json() as { error: { code: string; message: string; requestId: string } };
    assert.equal(response.status, 413);
    assert.equal(body.error.code, 'PAYLOAD_TOO_LARGE');
    assert.match(body.error.message, /size limit/i);
    assert.ok(body.error.requestId);
    assert.equal(JSON.stringify(body).includes('entity.too.large'), false);
  });
});

test('OpenAPI JSON and Swagger UI document the Express API without authentication', async () => {
  const app = createApp({ database: { check: async () => undefined }, logger: silentLogger });

  await withServer(app, async (baseUrl) => {
    const schemaResponse = await fetch(`${baseUrl}/api/openapi.json`);
    const schema = await schemaResponse.json() as {
      openapi: string;
      paths: Record<string, Record<string, unknown>>;
      components: { securitySchemes: Record<string, { type: string; scheme?: string; name?: string }> };
      'x-rate-limit-policy': { enforced: boolean };
      'x-api-versioning': { currentPrefix: string; currentVersion: string };
    };
    assert.equal(schemaResponse.status, 200);
    assert.equal(schema.openapi, '3.0.3');
    assert.ok(schema.paths['/api/v1/auth/login']?.post);
    assert.ok(schema.paths['/api/v1/organizations/{orgId}/projects']?.get);
    assert.ok(schema.paths['/api/v1/webhooks/events']?.post);
    assert.equal(schema.components.securitySchemes.BearerAuth?.scheme, 'bearer');
    assert.equal(schema.components.securitySchemes.RefreshCookie?.name, 'worksphere_refresh');
    assert.equal(schema['x-rate-limit-policy'].enforced, false);
    assert.equal(schema['x-api-versioning'].currentPrefix, '/api/v1');
    assert.equal(schema['x-api-versioning'].currentVersion, '1.0.0');

    const updateTask = schema.paths['/api/v1/organizations/{orgId}/tasks/{taskId}']?.patch as {
      parameters: Array<{ name: string; in: string; required: boolean }>;
      responses: Record<string, unknown>;
    };
    assert.ok(updateTask.parameters.some((parameter) => parameter.name === 'If-Match' && parameter.in === 'header' && parameter.required));
    assert.ok(updateTask.responses['428']);

    const docsResponse = await fetch(`${baseUrl}/api/docs`);
    const html = await docsResponse.text();
    assert.equal(docsResponse.status, 200);
    assert.match(docsResponse.headers.get('content-type') ?? '', /text\/html/);
    assert.match(html, /WorkSphere API Documentation/);
  });
});
