import type { PoolClient } from 'pg';
import { pool } from './pool';

/** Run a group of SQL statements atomically using one checked-out connection. */
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error(JSON.stringify({
        level: 'error',
        event: 'postgres_transaction_rollback_failed',
        message: rollbackError instanceof Error ? rollbackError.message : 'Unknown rollback error',
      }));
    }
    throw error;
  } finally {
    client.release();
  }
}
