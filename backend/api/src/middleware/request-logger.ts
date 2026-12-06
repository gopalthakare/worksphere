import type { RequestHandler } from 'express';

export type StructuredLogger = (entry: Record<string, unknown>) => void;

export const jsonLogger: StructuredLogger = (entry) => {
  console.log(JSON.stringify(entry));
};

export function requestLogger(log: StructuredLogger = jsonLogger): RequestHandler {
  return (req, res, next) => {
    const startedAt = process.hrtime.bigint();

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      log({
        level: res.statusCode >= 500 ? 'error' : 'info',
        event: 'http_request',
        requestId: res.locals.requestId,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
      });
    });

    next();
  };
}
