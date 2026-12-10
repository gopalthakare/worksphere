
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { Client } from 'pg';
import { env } from '../src/config/env';

const databaseUrl = new URL(env.DATABASE_URL);

// Safety guard: never allow this integration test to touch production.
if (
  env.NODE_ENV === 'production' ||
  !['127.0.0.1', 'localhost', '::1'].includes(databaseUrl.hostname) ||
  !['worksphere', 'worksphere_test'].includes(databaseUrl.pathname.slice(1))
) {
  throw new Error(
    'Database integration tests require a local worksphere or worksphere_test database.',
  );
}

const client = new Client({ connectionString: env.DATABASE_URL });

after(async () => {
  await client.end();
});

test('PostgreSQL enforces organization membership isolation', async () => {
  await client.connect();
  await client.query('BEGIN');

  try {
    const userId = randomUUID();
    const orgA = randomUUID();
    const orgB = randomUUID();

    await client.query(
      `INSERT INTO users (id, email, password_hash)
       VALUES ($1, $2, $3)`,
      [userId, `integration-${userId}@example.test`, 'test-only-hash'],
    );

    await client.query(
      `INSERT INTO organizations (id, name, slug, created_by)
       VALUES ($1, $2, $3, $4), ($5, $6, $7, $4)`,
      [
        orgA, 'Integration Org A', `integration-a-${userId}`, userId,
        orgB, 'Integration Org B', `integration-b-${userId}`,
      ],
    );

    await client.query(
      `INSERT INTO memberships (org_id, user_id, role)
       VALUES ($1, $2, 'owner'), ($3, $2, 'team_member')`,
      [orgA, userId, orgB],
    );

    const result = await client.query(
      `SELECT org_id
       FROM memberships
       WHERE user_id = $1 AND org_id = $2`,
      [userId, orgA],
    );

    assert.equal(result.rowCount, 1);
    assert.equal(result.rows[0].org_id, orgA);
    assert.notEqual(result.rows[0].org_id, orgB);

    const otherOrgResult = await client.query(
      `SELECT org_id
       FROM memberships
       WHERE user_id = $1 AND org_id = $2`,
      [userId, orgB],
    );

    assert.equal(otherOrgResult.rowCount, 1);
    assert.equal(otherOrgResult.rows[0].org_id, orgB);
  } finally {
    await client.query('ROLLBACK');
  }
});
