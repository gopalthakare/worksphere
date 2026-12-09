import { createApp } from './app';
import { env } from './config/env';
import { pool, checkDatabaseConnection } from './db/pool';
import { startWorkflowWorker } from './services/workflow-engine';

const app = createApp({
  database: { check: checkDatabaseConnection },
  corsOrigins: env.corsOrigins,
});

const stopWorkflowWorker = startWorkflowWorker();

const server = app.listen(env.API_PORT, env.API_HOST, () => {
  console.log(JSON.stringify({
    level: 'info',
    event: 'server_started',
    service: 'worksphere-api',
    host: env.API_HOST,
    port: env.API_PORT,
    environment: env.NODE_ENV,
  }));
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(JSON.stringify({ level: 'info', event: 'server_shutdown_started', signal }));

  const forceExit = setTimeout(() => {
    console.error(JSON.stringify({ level: 'error', event: 'server_shutdown_timeout' }));
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  stopWorkflowWorker();
  server.close(async (error) => {
    try {
      await pool.end();
      if (error) throw error;
      clearTimeout(forceExit);
      process.exit(0);
    } catch (shutdownError) {
      console.error(JSON.stringify({
        level: 'error',
        event: 'server_shutdown_failed',
        message: shutdownError instanceof Error ? shutdownError.message : 'Unknown shutdown error',
      }));
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

server.on('error', async (error) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'server_start_failed',
    message: error.message,
  }));
  await pool.end().catch(() => undefined);
  process.exitCode = 1;
});
