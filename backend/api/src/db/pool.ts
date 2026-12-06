import { Pool } from 'pg';
import { env } from '../config/env';

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: env.DB_IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: env.DB_CONNECT_TIMEOUT_MS,
  ...(env.DB_SSL ? { ssl: { rejectUnauthorized: true } } : {}),
});

pool.on('error', (error) => {
  // An idle client can emit an error outside a request. Log a safe summary;
  // never print connection strings or credentials.
  console.error(JSON.stringify({
    level: 'error',
    event: 'postgres_idle_client_error',
    message: error.message,
  }));
});

export async function checkDatabaseConnection(): Promise<void> {
  await pool.query('SELECT 1');
}
